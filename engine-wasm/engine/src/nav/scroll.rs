/// Rows an item covers, counted from the top of the card. Both ends are included.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct RowSpan {
    pub first: u32,
    pub last: u32,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Travel {
    Up,
    Down,
}

/// The rows of a card that are on the display, and where its items are.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RowWindow {
    pub offset: u32,
    pub rows: u32,
    pub content_rows: u32,
    /// One per focusable item, in focus order.
    pub items: Vec<RowSpan>,
}

impl RowWindow {
    /// One visible row is enough to count as on the display. An item the layout
    /// does not know cannot be hidden.
    pub fn shows(&self, item: usize) -> bool {
        self.items
            .get(item)
            .is_none_or(|span| span.first < self.end() && span.last >= self.offset)
    }

    /// Smallest move that shows the whole item. An item taller than the display
    /// shows its first rows for Down and its last rows for Up.
    pub fn offset_showing(&self, item: usize, travel: Travel) -> u32 {
        let Some(span) = self.items.get(item) else {
            return self.offset;
        };
        let first_on_top = span.first;
        let last_at_bottom = span.last.saturating_add(1).saturating_sub(self.rows);
        // Every offset from `last_at_bottom` to `first_on_top` shows the whole
        // item. An item taller than the display has no such offset.
        if last_at_bottom > first_on_top {
            match travel {
                Travel::Up => last_at_bottom,
                Travel::Down => first_on_top,
            }
        } else {
            self.offset.clamp(last_at_bottom, first_on_top)
        }
    }

    /// Focus and offset after one Up or Down press.
    pub fn step(&self, focused: usize, travel: Travel) -> (usize, u32) {
        if let Some(next) = self.next_in_reach(focused, travel) {
            return (next, self.offset_showing(next, travel));
        }
        let last = self.items.len().checked_sub(1);
        match travel {
            Travel::Down if self.offset < self.max_offset() => (focused, self.offset + 1),
            Travel::Up if self.offset > 0 => (focused, self.offset - 1),
            // The card has been read to its end. Without items there is nothing
            // to wrap to.
            Travel::Down => last.map_or((focused, self.offset), |_| (0, 0)),
            Travel::Up => last.map_or((focused, self.offset), |last| (last, self.max_offset())),
        }
    }

    /// The next item that is on the display, or one row beyond it.
    fn next_in_reach(&self, focused: usize, travel: Travel) -> Option<usize> {
        let current = self.items.get(focused)?;
        // `ahead` means that the focused item is hidden in the direction of
        // travel, as it can be after the wheel. An item already passed is never
        // picked again: items that share rows would trap the keys in a loop.
        match travel {
            Travel::Down => {
                let ahead = current.first >= self.end();
                let mut candidates = if ahead {
                    0..focused + 1
                } else {
                    focused + 1..self.items.len()
                };
                candidates.find(|item| {
                    let span = self.items[*item];
                    span.last >= self.offset && span.first <= self.end()
                })
            }
            Travel::Up => {
                let ahead = current.last < self.offset;
                let candidates = if ahead {
                    focused..self.items.len()
                } else {
                    0..focused
                };
                candidates.rev().find(|item| {
                    let span = self.items[*item];
                    span.first < self.end() && span.last.saturating_add(1) >= self.offset
                })
            }
        }
    }

    /// The first row below the display.
    pub fn end(&self) -> u32 {
        self.offset.saturating_add(self.rows)
    }

    fn max_offset(&self) -> u32 {
        self.content_rows.saturating_sub(self.rows)
    }
}

#[cfg(test)]
mod tests {
    use super::{RowSpan, RowWindow, Travel};
    use Travel::{Down, Up};

    fn window(offset: u32, rows: u32, content_rows: u32, items: &[(u32, u32)]) -> RowWindow {
        RowWindow {
            offset,
            rows,
            content_rows,
            items: items
                .iter()
                .map(|&(first, last)| RowSpan { first, last })
                .collect(),
        }
    }

    #[test]
    fn a_card_that_fits_wraps_focus_and_never_scrolls() {
        let card = window(0, 4, 4, &[(0, 0), (1, 1), (3, 3)]);
        assert_eq!(card.step(0, Down), (1, 0));
        assert_eq!(card.step(1, Down), (2, 0));
        assert_eq!(card.step(2, Down), (0, 0));
        assert_eq!(card.step(0, Up), (2, 0));
        assert_eq!(card.step(2, Up), (1, 0));
    }

    #[test]
    fn an_item_one_row_beyond_the_display_takes_focus_and_is_shown_whole() {
        let card = window(0, 4, 10, &[(0, 0), (4, 5)]);
        assert_eq!(card.step(0, Down), (1, 2));

        let card = window(6, 4, 10, &[(4, 5), (9, 9)]);
        assert_eq!(card.step(1, Up), (0, 4));
    }

    #[test]
    fn an_item_further_away_scrolls_one_row_and_keeps_focus() {
        let card = window(0, 4, 10, &[(0, 0), (5, 5)]);
        assert_eq!(card.step(0, Down), (0, 1));

        let card = window(6, 4, 10, &[(4, 4), (9, 9)]);
        assert_eq!(card.step(1, Up), (1, 5));
    }

    #[test]
    fn focus_wraps_only_after_the_rest_of_the_card_was_shown() {
        let items = [(0, 0), (3, 3)];
        assert_eq!(window(4, 4, 9, &items).step(1, Down), (1, 5));
        assert_eq!(window(5, 4, 9, &items).step(1, Down), (0, 0));

        let items = [(5, 5), (8, 8)];
        assert_eq!(window(1, 4, 9, &items).step(0, Up), (0, 0));
        assert_eq!(window(0, 4, 9, &items).step(0, Up), (1, 5));
    }

    #[test]
    fn a_card_without_items_scrolls_and_stops_at_both_ends() {
        assert_eq!(window(0, 4, 6, &[]).step(0, Down), (0, 1));
        assert_eq!(window(2, 4, 6, &[]).step(0, Down), (0, 2));
        assert_eq!(window(2, 4, 6, &[]).step(0, Up), (0, 1));
        assert_eq!(window(0, 4, 6, &[]).step(0, Up), (0, 0));
        assert_eq!(window(0, 4, 0, &[]).step(0, Down), (0, 0));
    }

    #[test]
    fn keys_start_from_what_is_shown_after_the_wheel() {
        // The focused item is behind the direction of travel.
        let items = [(0, 0), (1, 1), (6, 6), (7, 7), (9, 9)];
        assert_eq!(window(5, 4, 10, &items).step(0, Down), (2, 5));
        assert_eq!(window(1, 4, 10, &items).step(4, Up), (1, 1));
        // The focused item is ahead of it.
        assert_eq!(window(0, 4, 10, &items).step(4, Down), (0, 0));
        assert_eq!(window(5, 4, 10, &items).step(0, Up), (3, 5));
    }

    #[test]
    fn a_first_item_below_the_first_screen_is_reached_by_scrolling() {
        let items = [(6, 6)];
        assert_eq!(window(0, 4, 8, &items).step(0, Down), (0, 1));
        assert_eq!(window(2, 4, 8, &items).step(0, Down), (0, 3));
        // Wrapping restores the state on arrival: top of the card, first item not yet shown.
        let top = window(4, 4, 8, &items);
        assert_eq!(top.step(0, Down), (0, 0));
    }

    #[test]
    fn an_item_taller_than_the_display_is_read_row_by_row() {
        let items = [(0, 0), (1, 7), (8, 8)];
        assert_eq!(window(0, 4, 9, &items).step(0, Down), (1, 1));
        assert_eq!(window(1, 4, 9, &items).step(1, Down), (1, 2));
        assert_eq!(window(4, 4, 9, &items).step(1, Down), (2, 5));

        assert_eq!(window(5, 4, 9, &items).step(2, Up), (1, 4));
        assert_eq!(window(4, 4, 9, &items).step(1, Up), (1, 3));
        assert_eq!(window(1, 4, 9, &items).step(1, Up), (0, 0));
    }

    #[test]
    fn items_that_share_rows_do_not_trap_the_keys() {
        let items = [(0, 2), (2, 4), (4, 4)];
        let card = window(1, 2, 8, &items);
        assert_eq!(card.step(1, Down), (1, 2));
        assert_eq!(window(2, 2, 8, &items).step(1, Down), (2, 3));
        assert_eq!(window(3, 2, 8, &items).step(2, Down), (2, 4));
        assert_eq!(window(5, 2, 8, &items).step(2, Down), (2, 6));
    }

    #[test]
    fn one_visible_row_counts_as_on_the_display() {
        let card = window(3, 4, 12, &[(0, 2), (1, 3), (6, 9), (7, 7)]);
        assert_eq!(
            [0, 1, 2, 3].map(|item| card.shows(item)),
            [false, true, true, false]
        );
    }

    #[test]
    fn showing_an_item_moves_as_little_as_possible() {
        let items = [(0, 1), (4, 5), (9, 10), (2, 9), (11, 11)];
        let card = window(3, 4, 12, &items);
        for travel in [Up, Down] {
            assert_eq!(card.offset_showing(0, travel), 0);
            assert_eq!(card.offset_showing(1, travel), 3);
            assert_eq!(card.offset_showing(2, travel), 7);
            assert_eq!(card.offset_showing(4, travel), 8);
        }
        assert_eq!(card.offset_showing(3, Down), 2);
        assert_eq!(card.offset_showing(3, Up), 6);
    }
}

#[cfg(all(test, not(target_arch = "wasm32")))]
mod properties {
    use proptest::collection::vec;
    use proptest::prelude::{prop_assert, prop_assert_eq, ProptestConfig, Strategy, TestCaseError};
    use proptest::test_runner::RngSeed;
    use proptest::{prop_oneof, proptest};

    use super::{RowSpan, RowWindow, Travel};

    /// A card seen on a display of 1 to 8 rows, scrolled anywhere, with any item
    /// focused. Each item starts on the last row of the one before it, or later.
    fn window_and_focus() -> impl Strategy<Value = (RowWindow, usize)> {
        let gap = prop_oneof![0..3_u32, 0..12_u32];
        let extra_rows = prop_oneof![0..1_u32, 0..3_u32, 0..12_u32];
        let sizes = (1..=8_u32, 0..12_u32, 0..u32::MAX, 0..usize::MAX);
        (vec((gap, extra_rows), 0..7), sizes).prop_map(
            |(spans, (rows, rows_after, offset, focused))| {
                let mut end = 0;
                let items: Vec<_> = spans
                    .into_iter()
                    .map(|(gap, extra)| {
                        let first = end + gap;
                        end = first + extra;
                        RowSpan { first, last: end }
                    })
                    .collect();
                let content_rows = items.last().map_or(0, |span| span.last + 1) + rows_after;
                let window = RowWindow {
                    offset: offset % (content_rows.saturating_sub(rows) + 1),
                    rows,
                    content_rows,
                    items,
                };
                let focused = focused.checked_rem(window.items.len()).unwrap_or(0);
                (window, focused)
            },
        )
    }

    /// Where reading a card in this direction begins, and where a key goes once it has
    /// read the card to its end.
    fn beginning(card: &RowWindow, travel: Travel) -> (usize, u32) {
        match travel {
            Travel::Down => (0, 0),
            Travel::Up => (card.items.len().saturating_sub(1), last_screen(card)),
        }
    }

    fn last_screen(card: &RowWindow) -> u32 {
        card.content_rows.saturating_sub(card.rows)
    }

    /// Hold a key until the card has been read to its end, and say which rows were shown
    /// and which items had focus while they were on the display.
    fn hold(
        mut card: RowWindow,
        mut focused: usize,
        travel: Travel,
    ) -> Result<(Vec<bool>, Vec<bool>), TestCaseError> {
        let beginning = beginning(&card, travel);
        let end = match travel {
            Travel::Down => last_screen(&card),
            Travel::Up => 0,
        };
        let mut shown = vec![false; card.content_rows as usize];
        let mut reached = vec![false; card.items.len()];
        for _ in 0..card.items.len() + card.content_rows as usize + 1 {
            for row in card.offset..card.end().min(card.content_rows) {
                shown[row as usize] = true;
            }
            if let Some(reached) = reached.get_mut(focused) {
                *reached |= card.shows(focused);
            }
            let before = (focused, card.offset);
            let next = card.step(focused, travel);
            if before.1 == end && (next == beginning || next == before) {
                return Ok((shown, reached));
            }
            (focused, card.offset) = next;
        }
        Err(TestCaseError::fail(format!("{travel:?} never ends")))
    }

    proptest! {
        #![proptest_config(ProptestConfig {
            cases: 2_048,
            failure_persistence: None,
            rng_seed: RngSeed::Fixed(1),
            ..ProptestConfig::default()
        })]

        #[test]
        fn showing_an_item_is_the_smallest_move((card, _) in window_and_focus()) {
            let last_screen = card.content_rows.saturating_sub(card.rows);
            for (item, span) in card.items.iter().enumerate() {
                let nearest = (0..=last_screen)
                    .filter(|offset| *offset <= span.first && span.last < offset + card.rows)
                    .min_by_key(|offset| offset.abs_diff(card.offset));
                // None shows all of an item that is taller than the display.
                let (up, down) = match nearest {
                    Some(offset) => (offset, offset),
                    None => (span.last + 1 - card.rows, span.first),
                };
                prop_assert_eq!(card.offset_showing(item, Travel::Up), up);
                prop_assert_eq!(card.offset_showing(item, Travel::Down), down);
            }
        }

        #[test]
        fn holding_a_key_reaches_the_end((card, focused) in window_and_focus()) {
            for travel in [Travel::Down, Travel::Up] {
                hold(card.clone(), focused, travel)?;

                let (focused, offset) = beginning(&card, travel);
                let whole = RowWindow { offset, ..card.clone() };
                let (shown, reached) = hold(whole, focused, travel)?;
                prop_assert!(shown.iter().all(|row| *row), "{travel:?} skips a row");
                prop_assert!(reached.iter().all(|item| *item), "{travel:?} skips an item");
            }
        }
    }
}
