use crate::layout::flow_layout::LayoutResult;
use crate::nav::scroll::{RowSpan, RowWindow, Travel};
use crate::*;

impl WmlEngine {
    /// The rows on the display and the rows of every focusable item. The
    /// presentation frame and the keys both read this, so they cannot disagree.
    pub(crate) fn row_window(&self, layout: &LayoutResult<'_>) -> RowWindow {
        let rows = ENGINE_VIEWPORT_ROWS;
        let content_rows = layout
            .segments
            .last()
            .map_or(0, |segment| segment.y.saturating_add(1))
            .max(layout.reserved_row_end);
        let offset = u32::try_from(self.viewport_offset_row)
            .unwrap_or(u32::MAX)
            .min(content_rows.saturating_sub(rows));

        let mut spans = vec![None::<RowSpan>; layout.focus_targets.len()];
        for segment in &layout.segments {
            let Some(index) = segment.focus_index else {
                continue;
            };
            // Segments are in row order.
            spans[index]
                .get_or_insert(RowSpan {
                    first: segment.y,
                    last: segment.y,
                })
                .last = segment.y;
        }
        // An item that paints nothing takes the rows of the item before it.
        let mut previous = RowSpan { first: 0, last: 0 };
        let items = spans
            .into_iter()
            .map(|span| {
                previous = span.unwrap_or(previous);
                previous
            })
            .collect();

        RowWindow {
            offset,
            rows,
            content_rows,
            items,
        }
    }

    fn lay_out_row_window(&self) -> Option<RowWindow> {
        let card = self.runtime_card_for_layout().ok()?;
        let layout = layout_card_with_limits(
            &card,
            self.viewport_cols,
            self.focused_link_idx,
            EngineRenderLimits::default(),
        )
        .ok()?;
        Some(self.row_window(&layout))
    }

    /// `None` when the active card cannot be laid out. Layout is driven by deck
    /// content, so a panic in it is contained here and traced. It must not stop
    /// a key or an edit: they may be the way off the card.
    fn current_row_window(&mut self) -> Option<RowWindow> {
        match self.read_with_panic_boundary(Self::lay_out_row_window) {
            Ok(window) => window,
            Err(message) => {
                self.push_trace("ENGINE_PANIC_CONTAINED", message);
                None
            }
        }
    }

    /// One Up or Down press. On a card that cannot be laid out it moves focus.
    pub(crate) fn step_focus_or_scroll(&mut self, travel: Travel, total: usize) {
        let focused = match self.current_row_window() {
            Some(window) => {
                let (focused, offset) = window.step(self.focused_link_idx, travel);
                self.viewport_offset_row = offset as usize;
                focused
            }
            None => match travel {
                Travel::Up => move_focus_up(self.focused_link_idx, total),
                Travel::Down => move_focus_down(self.focused_link_idx, total),
            },
        };
        self.set_focused_link_idx_with_debug(focused);
    }

    /// `true` when the card cannot be laid out, so that OK can still act on it.
    pub(crate) fn focused_item_is_visible(&mut self) -> bool {
        self.current_row_window()
            .is_none_or(|window| window.shows(self.focused_link_idx))
    }

    /// Scroll just enough to show the focused item. `travel` picks which end of
    /// an item taller than the display is shown.
    pub(crate) fn show_focused_item(&mut self, travel: Travel) {
        if let Some(window) = self.current_row_window() {
            self.viewport_offset_row =
                window.offset_showing(self.focused_link_idx, travel) as usize;
        }
    }
}
