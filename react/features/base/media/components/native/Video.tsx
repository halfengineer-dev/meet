import React, { Component, createRef } from 'react';
import { GestureResponderEvent, Platform } from 'react-native';
import { MediaStream, RTCPIPView, RTCView, startIOSPIP, stopIOSPIP } from 'react-native-webrtc';

import Pressable from '../../../react/components/native/Pressable';

import VideoTransform from './VideoTransform';
import styles from './styles';

let activeIosPipRef: React.RefObject<any> | null = null;

/**
 * Triggers iOS AVPictureInPictureController for the active remote stage RTCPIPView.
 * Returns true if the native command was dispatched, false if no eligible view is mounted.
 */
export function triggerManualIosPip(): boolean {
    if (Platform.OS !== 'ios' || !activeIosPipRef?.current) {
        return false;
    }
    try {
        startIOSPIP?.(activeIosPipRef);

        return true;
    } catch {
        return false;
    }
}

/**
 * Stops iOS AVPictureInPictureController if currently active.
 */
export function stopManualIosPip(): void {
    if (Platform.OS !== 'ios' || !activeIosPipRef?.current) {
        return;
    }
    try {
        stopIOSPIP?.(activeIosPipRef);
    } catch {
        // Ignore if already dismissed
    }
}

/**
 * The type of the React {@code Component} props of {@link Video}.
 */
interface IProps {
    autoPipEnabled?: boolean;

    iosPipEnabled?: boolean;

    mirror: boolean;

    onPlaying: Function;

    /**
     * Callback to invoke when the {@code Video} is clicked/pressed.
     */
    onPress?: (event: GestureResponderEvent) => void;

    stream: MediaStream;

    /**
     * Similarly to the CSS property z-index, specifies the z-order of this
     * Video in the stacking space of all Videos. When Videos overlap,
     * zOrder determines which one covers the other. A Video with a larger
     * zOrder generally covers a Video with a lower one.
     *
     * Non-overlapping Videos may safely share a z-order (because one does
     * not have to cover the other).
     *
     * The support for zOrder is platform-dependent and/or
     * implementation-specific. Thus, specifying a value for zOrder is to be
     * thought of as giving a hint rather than as imposing a requirement.
     * For example, video renderers such as Video are commonly implemented
     * using OpenGL and OpenGL views may have different numbers of layers in
     * their stacking space. Android has three: a layer below the window
     * (aka default), a layer below the window again but above the previous
     * layer (aka media overlay), and above the window. Consequently, it is
     * advisable to limit the number of utilized layers in the stacking
     * space to the minimum sufficient for the desired display. For example,
     * a video call application usually needs a maximum of two zOrder
     * values: 0 for the remote video(s) which appear in the background, and
     * 1 for the local video(s) which appear above the remote video(s).
     */
    zOrder?: number;

    /**
     * Indicates whether zooming (pinch to zoom and/or drag) is enabled.
     */
    zoomEnabled: boolean;
}

/**
 * The React Native {@link Component} which is similar to Web's
 * {@code HTMLVideoElement} and wraps around react-native-webrtc's
 * {@link RTCView}.
 */
export default class Video extends Component<IProps> {
    _pipRef = createRef<any>();

    /**
     * React Component method that executes once component is mounted.
     *
     * @inheritdoc
     */
    override componentDidMount() {
        // RTCView currently does not support media events, so just fire
        // onPlaying callback when <RTCView> is rendered.
        const { iosPipEnabled, onPlaying } = this.props;

        if (Platform.OS === 'ios' && iosPipEnabled) {
            activeIosPipRef = this._pipRef;
        }
        onPlaying?.();
    }

    override componentDidUpdate(prevProps: IProps) {
        if (Platform.OS === 'ios') {
            if (this.props.iosPipEnabled && this.props.stream) {
                activeIosPipRef = this._pipRef;
            } else if (prevProps.iosPipEnabled && !this.props.iosPipEnabled && activeIosPipRef === this._pipRef) {
                activeIosPipRef = null;
            }
        }
    }

    override componentWillUnmount() {
        if (activeIosPipRef === this._pipRef) {
            activeIosPipRef = null;
        }
    }

    /**
     * Implements React's {@link Component#render()}.
     *
     * @inheritdoc
     * @returns {ReactElement|null}
     */
    override render() {
        const { autoPipEnabled, iosPipEnabled, onPress, stream, zoomEnabled } = this.props;

        if (stream) {
            // RTCView / RTCPIPView (iOS PiP enabled strictly for single remote stage view)
            const style = styles.video;
            const objectFit
                = zoomEnabled
                    ? 'contain'
                    : 'cover';
            const useIosPip = Platform.OS === 'ios' && Boolean(iosPipEnabled) && Boolean(RTCPIPView);
            const rtcView = useIosPip ? (
                <RTCPIPView
                    iosPIP = { {
                        enabled: true,
                        preferredSize: { width: 320, height: 180 },
                        startAutomatically: autoPipEnabled !== false,
                        stopAutomatically: true
                    } }
                    mirror = { this.props.mirror }
                    objectFit = { objectFit }
                    ref = { this._pipRef }
                    streamURL = { stream.toURL() }
                    style = { style }
                    zOrder = { this.props.zOrder } />
            ) : (
                <RTCView
                    mirror = { this.props.mirror }
                    objectFit = { objectFit }
                    streamURL = { stream.toURL() }
                    style = { style }
                    zOrder = { this.props.zOrder } />
            );

            // VideoTransform implements "pinch to zoom". As part of "pinch to
            // zoom", it implements onPress, of course.
            if (zoomEnabled) {
                return (
                    <VideoTransform
                        enabled = { zoomEnabled }
                        onPress = { onPress }
                        streamId = { stream.id }
                        style = { style }>
                        { rtcView }
                    </VideoTransform>
                );
            }

            // XXX Unfortunately, VideoTransform implements a custom press
            // detection which has been observed to be very picky about the
            // precision of the press unlike the builtin/default/standard press
            // detection which is forgiving to imperceptible movements while
            // pressing. It's not acceptable to be so picky, especially when
            // "pinch to zoom" is not enabled.
            return (
                <Pressable onPress = { onPress }>
                    { rtcView }
                </Pressable>
            );
        }

        // RTCView has peculiarities which may or may not be platform specific.
        // For example, it doesn't accept an empty streamURL. If the execution
        // reached here, it means that we explicitly chose to not initialize an
        // RTCView as a way of dealing with its idiosyncrasies.
        return null;
    }
}
