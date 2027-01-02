// Request activation from the parent side of the test. On macOS a background
// application's own activate request may leave its window without key status.
#import <AppKit/AppKit.h>

int main(int argc, const char *argv[]) {
  @autoreleasepool {
    if (argc != 4) return 1;
    NSRunningApplication *app =
        [NSRunningApplication runningApplicationWithProcessIdentifier:atoi(argv[1])];
    NSString *identifier = [NSString stringWithUTF8String:argv[2]];
    NSURL *binary = [NSURL fileURLWithPath:[NSString stringWithUTF8String:argv[3]]];
    if (![identifier hasPrefix:@"com.wavenav.waves-e2e-"] ||
        ![identifier isEqualToString:app.bundleIdentifier] ||
        ![binary.URLByResolvingSymlinksInPath.path
            isEqualToString:app.executableURL.URLByResolvingSymlinksInPath.path]) return 1;
    [app activateWithOptions:NSApplicationActivateAllWindows];
    return 0;
  }
}
