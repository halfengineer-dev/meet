import React, { ChangeEvent, MouseEvent, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { makeStyles } from 'tss-react/mui';

import { IReduxState } from '../../../app/types';
import { openDialog } from '../../../base/dialog/actions';
import { updateSettings } from '../../../base/settings/actions';
import Button from '../../../base/ui/components/web/Button';
import Checkbox from '../../../base/ui/components/web/Checkbox';
import Select from '../../../base/ui/components/web/Select';
import Switch from '../../../base/ui/components/web/Switch';
import { isE2EEOnInMeeting } from '../../../e2ee/functions';
import { RecordingTranscriptionDialog } from '../../../recording/components/Recording';
import { isRecorderTranscriptionsRunning } from '../../../transcribing/functions';
import { setRequestingSubtitles } from '../../actions.any';
import {
    canStartSubtitles,
    getAvailableSpokenLanguages,
    getAvailableSubtitlesLanguages,
    isTranslationEnabled
} from '../../functions.any';

import TranscriptHistoryDialog from './TranscriptHistoryDialog';

interface IProps {
    onClose?: () => void;
}

const useStyles = makeStyles()(theme => {
    return {
        panel: {
            width: '310px',
            maxWidth: 'calc(100vw - 32px)',
            padding: theme.spacing(3),
            backgroundColor: theme.palette.ui01,
            borderRadius: '10px',
            color: theme.palette.text01,
            display: 'flex',
            flexDirection: 'column',
            gap: theme.spacing(2.5),
            boxSizing: 'border-box'
        },
        headerRow: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingBottom: theme.spacing(1.5),
            borderBottom: `1px solid ${theme.palette.ui03}`
        },
        headerTitle: {
            ...theme.typography.bodyShortBold,
            color: theme.palette.text01
        },
        section: {
            display: 'flex',
            flexDirection: 'column',
            gap: '6px'
        },
        sectionLabel: {
            ...theme.typography.labelBold,
            color: theme.palette.text02,
            fontSize: '0.75rem'
        },
        segmentedRow: {
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '6px'
        },
        segmentBtn: {
            appearance: 'none',
            border: `1px solid ${theme.palette.ui03}`,
            borderRadius: '6px',
            backgroundColor: theme.palette.ui02,
            color: theme.palette.text01,
            fontSize: '0.75rem',
            fontWeight: 600,
            padding: '7px 6px',
            cursor: 'pointer',
            textAlign: 'center',
            transition: 'background-color 140ms ease, border-color 140ms ease',
            '&:hover': {
                backgroundColor: theme.palette.ui03
            },
            '&.active': {
                backgroundColor: theme.palette.action01,
                borderColor: theme.palette.action01,
                color: '#FFFFFF'
            }
        },
        warningNote: {
            ...theme.typography.labelRegular,
            color: theme.palette.warning01 || '#F59E0B',
            fontSize: '0.75rem'
        },
        footer: {
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingTop: theme.spacing(1),
            borderTop: `1px solid ${theme.palette.ui03}`
        }
    };
});

/**
 * Reusable caption controls panel shared by the toolbar popover and mobile settings dialog.
 *
 * @param {IProps} props - Component props.
 * @returns {JSX.Element} Rendered caption settings panel.
 */
export default function CaptionSettingsPanel({ onClose }: IProps) {
    const { classes, cx } = useStyles();
    const { t } = useTranslation();
    const dispatch = useDispatch();

    const requestingSubtitles = useSelector((state: IReduxState) => state['features/subtitles']._requestingSubtitles);
    const targetLanguage = useSelector((state: IReduxState) => state['features/subtitles']._language);
    const historyCount = useSelector((state: IReduxState) =>
        state['features/subtitles'].subtitlesHistory.filter(item => !item.interim && item.text?.trim()).length
    );
    const {
        captionBackground = 'auto',
        captionFontSize = 'medium',
        captionShowSpeaker = true,
        transcriptionLanguage = 'auto'
    } = useSelector((state: IReduxState) => state['features/base/settings']);

    const { conference } = useSelector((state: IReduxState) => state['features/base/conference']);
    const asyncTranscription = Boolean(conference?.getMetadataHandler()?.getMetadata()?.asyncTranscription);
    const recorderTranscribing = useSelector(isRecorderTranscriptionsRunning);
    const canStart = useSelector(canStartSubtitles);
    const e2eeEnabled = useSelector(isE2EEOnInMeeting);
    const translationEnabled = useSelector(isTranslationEnabled);

    const spokenCodes = useSelector(getAvailableSpokenLanguages);
    const currentTranslationCode = targetLanguage?.replace('translation-languages:', '') ?? '';
    const translationCodes = useSelector((state: IReduxState) =>
        getAvailableSubtitlesLanguages(state, currentTranslationCode || undefined)
    );

    const onToggleCaptions = useCallback((checked?: boolean) => {
        const nextEnabled = typeof checked === 'boolean' ? checked : !requestingSubtitles;

        if (nextEnabled && e2eeEnabled) {
            return;
        }
        if (nextEnabled && asyncTranscription && !recorderTranscribing) {
            onClose?.();
            dispatch(openDialog('RecordingTranscriptionDialog', RecordingTranscriptionDialog, {
                recordAudioAndVideo: false
            }));

            return;
        }

        dispatch(setRequestingSubtitles(nextEnabled, nextEnabled, targetLanguage));
    }, [ asyncTranscription, dispatch, e2eeEnabled, onClose, recorderTranscribing, requestingSubtitles, targetLanguage ]);

    const onSpokenLanguageChange = useCallback((e: ChangeEvent<HTMLSelectElement>) => {
        const nextLang = e.target.value || 'auto';

        dispatch(updateSettings({ transcriptionLanguage: nextLang }));
    }, [ dispatch ]);

    const onTranslationLanguageChange = useCallback((e: ChangeEvent<HTMLSelectElement>) => {
        const val = e.target.value;
        const nextTarget = val === 'original' ? null : `translation-languages:${val}`;

        dispatch(setRequestingSubtitles(true, true, nextTarget));
    }, [ dispatch ]);

    const onShowSpeakerChange = useCallback(({ target: { checked } }: ChangeEvent<HTMLInputElement>) => {
        dispatch(updateSettings({ captionShowSpeaker: checked }));
    }, [ dispatch ]);

    const onOpenHistory = useCallback(() => {
        onClose?.();
        dispatch(openDialog('TranscriptHistoryDialog', TranscriptHistoryDialog));
    }, [ dispatch, onClose ]);

    const onPanelClick = useCallback((e: MouseEvent<HTMLDivElement>) => {
        e.stopPropagation();
    }, []);

    const onSelectFontSize = useCallback((e: MouseEvent<HTMLButtonElement>) => {
        const size = e.currentTarget.dataset.size as 'small' | 'medium' | 'large' | undefined;

        if (size) {
            dispatch(updateSettings({ captionFontSize: size }));
        }
    }, [ dispatch ]);

    const onSelectBackground = useCallback((e: MouseEvent<HTMLButtonElement>) => {
        const background = e.currentTarget.dataset.background as 'auto' | 'dark' | 'transparent' | undefined;

        if (background) {
            dispatch(updateSettings({ captionBackground: background }));
        }
    }, [ dispatch ]);

    const spokenOptions = [
        {
            value: 'auto',
            label: t('transcribing.autoDetectLanguage')
        },
        ...spokenCodes.map(code => {
            const label = t(`translation-languages:${code}`);

            return {
                value: code,
                label: label === `translation-languages:${code}` ? code.toUpperCase() : label
            };
        })
    ];

    const translationOptions = [
        {
            value: 'original',
            label: t('transcribing.original')
        },
        ...translationCodes.map(code => {
            const label = t(`translation-languages:${code}`);

            return {
                value: code,
                label: label === `translation-languages:${code}` ? code.toUpperCase() : label
            };
        })
    ];

    const toggleDisabled = (e2eeEnabled && !requestingSubtitles) || (!requestingSubtitles && !canStart);

    return (
        <div
            className = { classes.panel }
            onClick = { onPanelClick }>
            <div className = { classes.headerRow }>
                <span className = { classes.headerTitle }>
                    { t('transcribing.captionsLabel') }
                </span>
                <Switch
                    checked = { requestingSubtitles }
                    disabled = { toggleDisabled }
                    id = 'caption-settings-toggle'
                    onChange = { onToggleCaptions } />
            </div>

            { e2eeEnabled && (
                <div className = { classes.warningNote }>
                    { t('transcribing.unavailableWithE2EE') }
                </div>
            ) }

            <div className = { classes.section }>
                <span className = { classes.sectionLabel }>
                    { t('transcribing.spokenLanguageLabel') }
                </span>
                <Select
                    id = 'caption-spoken-language-select'
                    onChange = { onSpokenLanguageChange }
                    options = { spokenOptions }
                    value = { transcriptionLanguage || 'auto' } />
            </div>

            { translationEnabled && (
                <div className = { classes.section }>
                    <span className = { classes.sectionLabel }>
                        { t('transcribing.translateTo') }
                    </span>
                    <Select
                        id = 'caption-translate-language-select'
                        onChange = { onTranslationLanguageChange }
                        options = { translationOptions }
                        value = { currentTranslationCode || 'original' } />
                </div>
            ) }

            <div className = { classes.section }>
                <span className = { classes.sectionLabel }>
                    { t('transcribing.fontSizeLabel') }
                </span>
                <div className = { classes.segmentedRow }>
                    {([
                        [ 'small', t('transcribing.fontSizeSmall') ],
                        [ 'medium', t('transcribing.fontSizeMedium') ],
                        [ 'large', t('transcribing.fontSizeLarge') ]
                    ] as const).map(([ value, label ]) => (
                        <button
                            className = { cx(classes.segmentBtn, captionFontSize === value && 'active') }
                            data-size = { value }
                            key = { value }
                            onClick = { onSelectFontSize }
                            type = 'button'>
                            { label }
                        </button>
                    ))}
                </div>
            </div>

            <div className = { classes.section }>
                <span className = { classes.sectionLabel }>
                    { t('transcribing.backgroundLabel') }
                </span>
                <div className = { classes.segmentedRow }>
                    {([
                        [ 'auto', t('transcribing.backgroundAuto') ],
                        [ 'dark', t('transcribing.backgroundDark') ],
                        [ 'transparent', t('transcribing.backgroundTransparent') ]
                    ] as const).map(([ value, label ]) => (
                        <button
                            className = { cx(classes.segmentBtn, captionBackground === value && 'active') }
                            data-background = { value }
                            key = { value }
                            onClick = { onSelectBackground }
                            type = 'button'>
                            { label }
                        </button>
                    ))}
                </div>
            </div>

            <Checkbox
                checked = { captionShowSpeaker }
                label = { t('transcribing.showSpeakerLabel') }
                name = 'caption-show-speaker'
                onChange = { onShowSpeakerChange } />

            <div className = { classes.footer }>
                <Button
                    accessibilityLabel = { t('transcribing.transcriptHistory') }
                    labelKey = 'transcribing.transcriptHistory'
                    onClick = { onOpenHistory }
                    size = 'small'
                    type = 'secondary' />
                { historyCount > 0 && (
                    <span className = { classes.sectionLabel }>
                        { historyCount }
                    </span>
                ) }
            </div>
        </div>
    );
}
