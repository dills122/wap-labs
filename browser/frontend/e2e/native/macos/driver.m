// Linked only into the disposable E2E executable. The parent writes one JSON
// request at a time on stdin and reads replies from its private pipe on fd 3.
// AppKit events never leave this process.
#import <AppKit/AppKit.h>
#import <WebKit/WebKit.h>
#include <unistd.h>

static NSWindow *other;
static WKWebView *web;

static WKWebView *findView(NSView *v) {
  if ([v isKindOfClass:WKWebView.class]) return (WKWebView *)v;
  for (NSView *child in v.subviews) {
    WKWebView *match = findView(child);
    if (match) return match;
  }
  return nil;
}

static void reply(id value, NSError *error) {
  NSWindow *w = web.window;
  NSDictionary *packet = @{
    @"value": value ?: NSNull.null, @"error": error ? @(error.code) : NSNull.null,
    @"active": @(NSApp.active), @"key": @(w.keyWindow),
    @"first": @(w.firstResponder == web),
    @"private": @(!web.configuration.websiteDataStore.persistent),
    @"height": @(web.bounds.size.height)
  };
  NSData *data = [NSJSONSerialization dataWithJSONObject:packet options:0 error:nil];
  NSFileHandle *pipe = [[NSFileHandle alloc] initWithFileDescriptor:3 closeOnDealloc:NO];
  [pipe writeData:data];
  [pipe writeData:[@"\n" dataUsingEncoding:NSUTF8StringEncoding]];
}

static void drive(NSDictionary *request) {
  NSWindow *w = web.window;
  NSString *op = request[@"op"];
  if (([op isEqual:@"click"] || [op isEqual:@"key"]) &&
      (!NSApp.active || !w.keyWindow || ([op isEqual:@"key"] && w.firstResponder != web))) {
    reply(nil, [NSError errorWithDomain:@"WavesFocus" code:1 userInfo:nil]);
    return;
  }
  if ([op isEqual:@"js"]) {
    [web evaluateJavaScript:request[@"script"] completionHandler:^(id result, NSError *err) {
      reply(result, err);
    }];
    return;
  } else if ([op isEqual:@"activate"]) {
    if (@available(macOS 14, *)) [NSApp activate];
    else [NSApp activateIgnoringOtherApps:YES];
    [w makeKeyAndOrderFront:nil];
    [other orderOut:nil];
  } else if ([op isEqual:@"switchWindow"]) {
    other = [[NSWindow alloc] initWithContentRect:NSMakeRect(100, 100, 160, 40)
        styleMask:NSWindowStyleMaskTitled backing:NSBackingStoreBuffered defer:NO];
    other.title = @"Waves focus test";
    [other makeKeyAndOrderFront:nil];
    reply(@(other.keyWindow), nil);
    return;
  } else if ([op isEqual:@"click"]) {
    CGFloat y = [request[@"y"] doubleValue];
    NSPoint p = [web convertPoint:NSMakePoint([request[@"x"] doubleValue],
      web.flipped ? y : web.bounds.size.height - y) toView:nil];
    for (NSNumber *kind in @[@(NSEventTypeLeftMouseDown), @(NSEventTypeLeftMouseUp)]) {
      [NSApp sendEvent:[NSEvent mouseEventWithType:kind.unsignedIntegerValue location:p
        modifierFlags:0 timestamp:NSProcessInfo.processInfo.systemUptime
        windowNumber:w.windowNumber context:nil eventNumber:1 clickCount:1 pressure:1]];
    }
  } else if ([op isEqual:@"key"]) {
    for (NSNumber *kind in @[@(NSEventTypeKeyDown), @(NSEventTypeKeyUp)]) {
      [NSApp sendEvent:[NSEvent keyEventWithType:kind.unsignedIntegerValue location:NSZeroPoint
        modifierFlags:[request[@"mods"] unsignedIntegerValue]
        timestamp:NSProcessInfo.processInfo.systemUptime windowNumber:w.windowNumber context:nil
        characters:request[@"ch"] charactersIgnoringModifiers:request[@"ch"]
        isARepeat:NO keyCode:[request[@"code"] unsignedShortValue]]];
    }
  }
  reply(nil, nil);
}

static void start(void) {
  for (NSWindow *w in NSApp.windows) {
    web = findView(w.contentView);
    if (web) break;
  }
  if (!web) {
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 100 * NSEC_PER_MSEC),
                   dispatch_get_main_queue(), ^{ start(); });
    return;
  }
  reply(NSBundle.mainBundle.bundleIdentifier, nil);
  dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED, 0), ^{
    char *line = NULL;
    size_t capacity = 0;
    ssize_t n;
    while ((n = getline(&line, &capacity, stdin)) > 0) @autoreleasepool {
      NSData *data = [NSData dataWithBytes:line length:n];
      NSDictionary *request = [NSJSONSerialization JSONObjectWithData:data options:0 error:nil];
      if (request) dispatch_async(dispatch_get_main_queue(), ^{ drive(request); });
    }
    free(line);
    dispatch_async(dispatch_get_main_queue(), ^{ [NSApp terminate:nil]; });
  });
}

__attribute__((constructor)) static void install(void) {
  if (!getenv("WAVES_ADDRESS_TEST")) return;
  dispatch_async(dispatch_get_main_queue(), ^{ start(); });
}
