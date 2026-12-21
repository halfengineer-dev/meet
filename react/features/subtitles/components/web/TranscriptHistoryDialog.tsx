import React from 'react';
import { useTranslation } from 'react-i18next';
import { useSelector } from 'react-redux';
import { makeStyles } from 'tss-react/mui';

import { IReduxState } from '../../../app/types';
import { getParticipantDisplayName } from '../../../base/participants/functions';
import Dialog from '../../../base/ui/components/web/Dialog';

const useStyles = makeStyles()(theme => {
    return {
        container: {
            display: 'flex',
            flexDirection: 'column',
            gap: theme.spacing(2),
            maxHeight: '62vh',
            overflowY: 'auto',
            paddingRight: theme.spacing(1)
        },
        emptyState: {
            ...theme.typography.bodyShortRegular,
            color: theme.palette.text02,
            padding: `${theme.spacing(4)} 0`,
            textAlign: 'center'
        },
        row: {
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            padding: '10px 12px',
            borderRadius: '8px',
            backgroundColor: theme.palette.ui02,
            border: `1px solid ${theme.palette.ui03}`
        },
        meta: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.75rem',
            color: theme.palette.text02
        },
        speaker: {
            fontWeight: 600,
            color: theme.palette.text01
        },
        text: {
            ...theme.typography.bodyShortRegular,
            color: theme.palette.text01,
            lineHeight: 1.45,
            wordBreak: 'break-word'
        }
    };
});

/**
 * Dialog displaying chronological subtitle history recorded during the meeting.
 *
 * @returns {JSX.Element} The transcript history dialog.
 */
export default function TranscriptHistoryDialog() {
    const { classes } = useStyles();
    const { t } = useTranslation();
    const subtitlesHistory = useSelector((state: IReduxState) => state['features/subtitles'].subtitlesHistory);
    const participantsMap = useSelector((state: IReduxState) =>
        subtitlesHistory.reduce<Record<string, string>>((acc, item) => {
            if (!acc[item.participantId]) {
                acc[item.participantId] = getParticipantDisplayName(state, item.participantId);
            }

            return acc;
        }, {})
    );

    const finalized = subtitlesHistory.filter(entry => !entry.interim && entry.text?.trim());

    return (
        <Dialog
            cancel = {{ hidden: true }}
            ok = {{ hidden: true }}
            size = 'medium'
            titleKey = 'transcribing.transcriptHistory'>
            <div className = { classes.container }>
                {finalized.length === 0 ? (
                    <div className = { classes.emptyState }>
                        { t('transcribing.noHistoryYet') }
                    </div>
                ) : (
                    finalized.map(entry => {
                        const speakerName = participantsMap[entry.participantId] || entry.participantId;
                        const formattedTime = entry.timestamp
                            ? new Date(entry.timestamp).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                                second: '2-digit'
                            })
                            : '';

                        return (
                            <div
                                className = { classes.row }
                                key = { `${entry.id}-${entry.language || 'src'}` }>
                                <div className = { classes.meta }>
                                    <span className = { classes.speaker }>{ speakerName }</span>
                                    <span>
                                        { entry.language ? `${entry.language.toUpperCase()} · ` : '' }
                                        { formattedTime }
                                    </span>
                                </div>
                                <div className = { classes.text }>{ entry.text }</div>
                            </div>
                        );
                    })
                )}
            </div>
        </Dialog>
    );
}
