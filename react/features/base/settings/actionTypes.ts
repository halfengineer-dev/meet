/**
 * Create an action for when the settings are updated.
 *
 * {
 *     type: SETTINGS_UPDATED,
 *     settings: {
 *         audioOutputDeviceId: string,
 *         avatarURL: string,
 *         cameraDeviceId: string,
 *         captionBackground: 'auto' | 'dark' | 'transparent',
 *         captionFontSize: 'small' | 'medium' | 'large',
 *         captionShowSpeaker: boolean,
 *         displayName: string,
 *         email: string,
 *         localFlipX: boolean,
 *         micDeviceId: string,
 *         serverURL: string,
 *         showSubtitlesOnStage: boolean,
 *         startLowBandwidthMode: boolean,
 *         startWithAudioMuted: boolean,
 *         startWithVideoMuted: boolean,
 *         startWithReactionsMuted: boolean,
 *         transcriptionLanguage: string
 *     }.
 * }.
 */
export const SETTINGS_UPDATED = 'SETTINGS_UPDATED';
