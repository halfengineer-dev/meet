#import <React/RCTEventEmitter.h>

static NSString *const kPipStateChangedNotification = @"RTCPIPControllerStateChanged";
static NSString *const kPipStateChangedEvent = @"org.jitsi.meet:features/pip#stateChanged";

/**
 * Bridges AVPictureInPictureController lifecycle notifications posted by
 * react-native-webrtc's PIPController to React Native JS.
 */
@interface RNPipEventEmitter : RCTEventEmitter
@end

@implementation RNPipEventEmitter {
    BOOL _observing;
}

RCT_EXPORT_MODULE();

+ (BOOL)requiresMainQueueSetup {
    return NO;
}

- (NSArray<NSString *> *)supportedEvents {
    return @[ kPipStateChangedEvent ];
}

- (NSDictionary *)constantsToExport {
    return @{
        @"PIP_STATE_CHANGED": kPipStateChangedEvent
    };
}

- (void)startObserving {
    if (_observing) {
        return;
    }

    _observing = YES;
    [[NSNotificationCenter defaultCenter] addObserver:self
                                             selector:@selector(handlePipStateChanged:)
                                                 name:kPipStateChangedNotification
                                               object:nil];
}

- (void)stopObserving {
    if (!_observing) {
        return;
    }

    _observing = NO;
    [[NSNotificationCenter defaultCenter] removeObserver:self
                                                    name:kPipStateChangedNotification
                                                  object:nil];
}

- (void)dealloc {
    [self stopObserving];
}

- (void)invalidate {
    [self stopObserving];
    [super invalidate];
}

- (void)handlePipStateChanged:(NSNotification *)notification {
    if (!_observing) {
        return;
    }

    NSDictionary *info = notification.userInfo ?: @{};
    [self sendEventWithName:kPipStateChangedEvent body:info];
}

@end
