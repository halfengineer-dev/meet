import { Theme } from '@mui/material';
import React from 'react';
import { useSelector } from 'react-redux';
import { makeStyles } from 'tss-react/mui';

import { IReduxState } from '../../../app/types';
import { getParticipantDisplayName } from '../../../base/participants/functions';
import { getVideospaceFloatingElementsBottomSpacing, remToPixels } from '../../../base/ui/functions.web';
import { getStageParticipantNameLabelHeight } from '../../../display-name/components/web/styles';
import { shouldDisplayStageParticipantBadge } from '../../../display-name/functions';
import { isToolboxVisible } from '../../../toolbox/functions.web';
import { LAYOUTS } from '../../../video-layout/constants';
import { getCurrentLayout } from '../../../video-layout/functions.any';
import { areClosedCaptionsEnabled, buildStageCaptionCues } from '../../functions.any';

type CaptionFontSize = 'small' | 'medium' | 'large';
type CaptionBackground = 'auto' | 'dark' | 'transparent';

interface IStyleProps {
    backgroundMode: CaptionBackground;
    clientHeight?: number;
    currentLayout?: string;
    filmstripVisible: boolean;
    fontSizeMode: CaptionFontSize;
    horizontalFilmstripHeight: number;
    isLifted: boolean;
    shiftUp: boolean;
    toolboxVisible: boolean;
}

const FONT_SCALE: Record<CaptionFontSize, number> = {
    small: 0.84,
    medium: 1.0,
    large: 1.24
};

const useStyles = makeStyles<IStyleProps>()((theme: Theme, props: IStyleProps) => {
    const {
        backgroundMode,
        clientHeight = 720,
        currentLayout,
        filmstripVisible,
        fontSizeMode,
        horizontalFilmstripHeight,
        isLifted,
        shiftUp,
        toolboxVisible
    } = props;

    const basePx = Math.max(15, Math.min(26, Math.round(clientHeight * 0.028 * FONT_SCALE[fontSizeMode])));
    const lineHeightPx = Math.round(basePx * 1.38);

    // Reserve clear space above the bottom toolbar and optional horizontal filmstrip or stage badge.
    let bottomOffsetPx = getVideospaceFloatingElementsBottomSpacing(theme, toolboxVisible);

    if (currentLayout === LAYOUTS.HORIZONTAL_FILMSTRIP_VIEW && filmstripVisible && horizontalFilmstripHeight > 0) {
        bottomOffsetPx += horizontalFilmstripHeight + 12;
    } else if (isLifted && currentLayout !== LAYOUTS.TILE_VIEW) {
        bottomOffsetPx += remToPixels(getStageParticipantNameLabelHeight(theme, clientHeight)) + 14;
    }

    const totalBottomPx = bottomOffsetPx + (shiftUp ? 30 : 0);

    const cueBackgroundStyles = backgroundMode === 'dark'
        ? {
            backgroundColor: 'rgba(6, 8, 12, 0.94)',
            boxShadow: '0 2px 12px rgba(0, 0, 0, 0.55)',
            borderRadius: '6px',
            padding: '5px 14px'
        }
        : backgroundMode === 'transparent'
            ? {
                backgroundColor: 'transparent',
                padding: '2px 8px',
                textShadow: [
                    '0 1px 3px rgba(0, 0, 0, 0.98)',
                    '0 0 8px rgba(0, 0, 0, 0.92)',
                    '1px 1px 2px rgba(0, 0, 0, 0.95)',
                    '-1px -1px 2px rgba(0, 0, 0, 0.95)'
                ].join(', ')
            }
            : {
                backgroundColor: 'rgba(10, 12, 16, 0.78)',
                backdropFilter: 'blur(6px)',
                boxShadow: '0 2px 10px rgba(0, 0, 0, 0.42)',
                borderRadius: '6px',
                padding: '5px 14px'
            };

    return {
        overlayRoot: {
            position: 'absolute',
            left: '50%',
            bottom: `calc(${totalBottomPx}px + env(safe-area-inset-bottom, 0px))`,
            transform: 'translateX(-50%)',
            width: 'min(840px, calc(100% - 32px))',
            maxWidth: '94%',
            zIndex: 7,
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '6px',
            textAlign: 'center',
            transition: 'bottom 200ms cubic-bezier(0.4, 0, 0.2, 1)',
            '@media (max-width: 600px)': {
                width: 'calc(100% - 20px)',
                bottom: `calc(${Math.max(totalBottomPx, 78)}px + env(safe-area-inset-bottom, 0px))`
            }
        },
        cueLine: {
            display: 'inline-block',
            maxWidth: '100%',
            color: '#FFFFFF',
            fontSize: `${basePx}px`,
            lineHeight: `${lineHeightPx}px`,
            fontWeight: 500,
            letterSpacing: '0.01em',
            overflowWrap: 'break-word',
            wordBreak: 'break-word',
            transition: 'opacity 140ms ease',
            '@media (max-width: 600px)': {
                fontSize: `${Math.max(14, Math.round(basePx * 0.9))}px`,
                lineHeight: `${Math.max(20, Math.round(lineHeightPx * 0.9))}px`
            },
            ...cueBackgroundStyles
        },
        interimCue: {
            opacity: 0.92
        },
        speakerTag: {
            fontWeight: 700,
            fontSize: '0.82em',
            color: '#93C5FD',
            marginRight: '8px',
            letterSpacing: '0.02em',
            verticalAlign: 'baseline'
        },
        cueText: {
            verticalAlign: 'baseline'
        }
    };
});

/**
 * YouTube-style live subtitle overlay anchored directly inside the active `#videospace` container.
 *
 * @returns {JSX.Element | null} Rendered subtitle overlay or null when hidden/empty.
 */
export default function Captions() {
    const enabled = useSelector(areClosedCaptionsEnabled);
    const displaySubtitles = useSelector((state: IReduxState) => state['features/subtitles']?._displaySubtitles);
    const requestingSubtitles = useSelector((state: IReduxState) => state['features/subtitles']?._requestingSubtitles);
    const transcriptMessages = useSelector((state: IReduxState) => state['features/subtitles']?._transcriptMessages);

    const {
        showSubtitlesOnStage = true,
        captionFontSize = 'medium',
        captionBackground = 'auto',
        captionShowSpeaker = true
    } = useSelector((state: IReduxState) => state['features/base/settings'] || {});

    const clientHeight = useSelector((state: IReduxState) => state['features/base/responsive-ui']?.clientHeight);
    const toolboxVisible = useSelector(isToolboxVisible);
    const shiftUp = useSelector((state: IReduxState) => Boolean(state['features/toolbox']?.shiftUp));
    const isLifted = useSelector((state: IReduxState) => Boolean(shouldDisplayStageParticipantBadge(state)));
    const currentLayout = useSelector(getCurrentLayout);
    const filmstripVisible = useSelector((state: IReduxState) => Boolean(state['features/filmstrip']?.visible));
    const horizontalFilmstripHeight = useSelector((state: IReduxState) =>
        state['features/filmstrip']?.horizontalViewDimensions?.remoteVideosContainer?.height ?? 0
    );

    const cues = useSelector((state: IReduxState) =>
        buildStageCaptionCues(
            transcriptMessages,
            (participantId, fallbackName) => {
                if (participantId) {
                    const resolved = getParticipantDisplayName(state, participantId);

                    if (resolved) {
                        return resolved;
                    }
                }

                return fallbackName || 'Speaker';
            },
            2
        )
    );

    const { classes, cx } = useStyles({
        backgroundMode: captionBackground,
        clientHeight,
        currentLayout,
        filmstripVisible,
        fontSizeMode: captionFontSize,
        horizontalFilmstripHeight,
        isLifted,
        shiftUp,
        toolboxVisible
    });

    if (!enabled || !showSubtitlesOnStage || !requestingSubtitles || !displaySubtitles || cues.length === 0) {
        return null;
    }

    return (
        <div
            aria-atomic = 'false'
            aria-live = 'polite'
            className = { classes.overlayRoot }
            data-testid = 'live-caption-overlay'
            role = 'region'>
            {cues.map(cue => (
                <div
                    className = { cx(classes.cueLine, cue.isInterim && classes.interimCue) }
                    key = { cue.id }>
                    { captionShowSpeaker && cue.speakerName && (
                        <span className = { classes.speakerTag }>
                            { `${cue.speakerName}:` }
                        </span>
                    ) }
                    <span className = { classes.cueText }>{ cue.text }</span>
                </div>
            ))}
        </div>
    );
}
