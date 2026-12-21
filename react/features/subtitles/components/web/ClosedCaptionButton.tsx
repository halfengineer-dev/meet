import React, { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';

import { IReduxState } from '../../../app/types';
import { isMobileBrowser } from '../../../base/environment/utils';
import { DEFAULT_LANGUAGE } from '../../../base/i18n/i18next';
import { IconArrowUp, IconSubtitles } from '../../../base/icons/svg';
import { MEET_FEATURES } from '../../../base/jwt/constants';
import AbstractButton, { IProps as AbstractButtonProps } from '../../../base/toolbox/components/AbstractButton';
import ToolboxButtonWithPopup from '../../../base/toolbox/components/web/ToolboxButtonWithPopup';
import { isInBreakoutRoom } from '../../../breakout-rooms/functions';
import { openChatTab } from '../../../chat/actions.web';
import { ChatTabs } from '../../../chat/constants';
import { isE2EEOnInMeeting } from '../../../e2ee/functions';
import { maybeShowPremiumFeatureDialog } from '../../../jaas/actions';
import { getTranscriptionLanguage } from '../../../transcribing/functions';
import { setRequestingSubtitles } from '../../actions.any';
import { toggleLanguageSelectorDialog } from '../../actions.web';
import { canStartSubtitles, isCCTabEnabled } from '../../functions.any';

import CaptionSettingsPanel from './CaptionSettingsPanel';

interface IClosedCaptionButtonProps extends AbstractButtonProps {
    contextMenu?: boolean;
}

/**
 * Toolbar button that toggles live captions directly and provides an attached
 * settings popover for spoken language, translation, font size, background, and speaker ID.
 *
 * @param {IClosedCaptionButtonProps} props - Button props.
 * @returns {JSX.Element | null} Rendered button.
 */
class BaseClosedCaptionButton extends AbstractButton<IClosedCaptionButtonProps & {
    _defaultLanguage: string;
    _e2eeEnabled: boolean;
    _isCCTabEnabled: boolean;
    _language: string | null;
    _onOpenSettings?: () => void;
    _requestingSubtitles: boolean;
}> {
    override icon = IconSubtitles;

    /**
     * Gets button text interpolation props.
     *
     * @returns {Object} Interpolation props.
     */
    override _getLabelProps() {
        const { t, _defaultLanguage, _language, _requestingSubtitles } = this.props;

        return {
            language: t(_requestingSubtitles
                ? _language ?? `translation-languages:${_defaultLanguage}`
                : 'transcribing.subtitlesOff')
        };
    }

    /**
     * Gets the button label key.
     *
     * @returns {string} Translation key.
     */
    override _getLabel() {
        return this.props._isCCTabEnabled ? 'toolbar.closedCaptions' : 'transcribing.captionsLabel';
    }

    /**
     * Gets the accessibility label key.
     *
     * @returns {string} Accessibility translation key.
     */
    override _getAccessibilityLabel() {
        return this.props._isCCTabEnabled
            ? 'toolbar.accessibilityLabel.closedCaptions'
            : 'toolbar.accessibilityLabel.cc';
    }

    /**
     * Gets tooltip translation key.
     *
     * @returns {string} Tooltip key.
     */
    override _getTooltip() {
        return this.props._isCCTabEnabled ? 'transcribing.openClosedCaptions' : 'transcribing.ccButtonTooltip';
    }

    /**
     * Indicates if captions are currently active.
     *
     * @returns {boolean} True when requesting captions.
     */
    override _isToggled() {
        return this.props._requestingSubtitles;
    }

    /**
     * Disables button under active E2EE unless already turned on.
     *
     * @returns {boolean} True if disabled.
     */
    override _isDisabled() {
        const { _e2eeEnabled, _isCCTabEnabled, _requestingSubtitles } = this.props;

        return Boolean(_e2eeEnabled) && !_requestingSubtitles && !_isCCTabEnabled;
    }

    /**
     * Disabled tooltip reason key.
     *
     * @returns {string} Reason key.
     */
    override _getDisabledReason() {
        return 'transcribing.unavailableWithE2EE';
    }

    /**
     * Handles primary click: toggles live captions ON/OFF directly on desktop,
     * or opens settings dialog when rendered inside overflow/context menus.
     *
     * @returns {void}
     */
    override _handleClick() {
        const {
            _isCCTabEnabled,
            _language,
            _onOpenSettings,
            _requestingSubtitles,
            contextMenu,
            dispatch
        } = this.props;

        const dialogShown = dispatch(maybeShowPremiumFeatureDialog(MEET_FEATURES.RECORDING));

        if (dialogShown) {
            return;
        }

        if (_isCCTabEnabled) {
            dispatch(openChatTab(ChatTabs.CLOSED_CAPTIONS));

            return;
        }

        if (contextMenu || isMobileBrowser()) {
            _onOpenSettings?.();

            return;
        }

        const nextEnabled = !_requestingSubtitles;

        dispatch(setRequestingSubtitles(nextEnabled, nextEnabled, _language));
    }
}

/**
 * Connected ClosedCaptionButton with inline settings popover on desktop and dialog fallback on mobile/overflow.
 *
 * @param {IClosedCaptionButtonProps} props - Component props.
 * @returns {JSX.Element | null} Rendered button with popup.
 */
export default function ClosedCaptionButton(props: IClosedCaptionButtonProps) {
    const { t } = useTranslation();
    const dispatch = useDispatch();
    const [ popoverVisible, setPopoverVisible ] = useState(false);

    const _requestingSubtitles = useSelector((state: IReduxState) => state['features/subtitles']._requestingSubtitles);
    const _language = useSelector((state: IReduxState) => state['features/subtitles']._language);
    const _e2eeEnabled = useSelector(isE2EEOnInMeeting);
    const _isCCTabEnabled = useSelector(isCCTabEnabled);
    const _inBreakoutRoom = useSelector(isInBreakoutRoom);
    const canStart = useSelector(canStartSubtitles);
    const transcriptionLanguage = useSelector((state: IReduxState) =>
        getTranscriptionLanguage(state['features/base/config'])
    );
    const defaultLang = transcriptionLanguage?.replace(/[-_].*/, '') ?? DEFAULT_LANGUAGE;
    const visible = props.visible ?? ((canStart || _isCCTabEnabled) && !_inBreakoutRoom);

    const onOpenPopover = useCallback(() => setPopoverVisible(true), []);
    const onClosePopover = useCallback(() => setPopoverVisible(false), []);
    const onOpenDialog = useCallback(() => dispatch(toggleLanguageSelectorDialog()), [ dispatch ]);

    if (!visible) {
        return null;
    }

    const buttonEl = (
        <BaseClosedCaptionButton
            { ...props }
            _defaultLanguage = { defaultLang }
            _e2eeEnabled = { _e2eeEnabled }
            _isCCTabEnabled = { _isCCTabEnabled }
            _language = { _language }
            _onOpenSettings = { onOpenDialog }
            _requestingSubtitles = { _requestingSubtitles }
            dispatch = { dispatch }
            t = { t }
            visible = { visible } />
    );

    if (props.contextMenu || _isCCTabEnabled || isMobileBrowser()) {
        return buttonEl;
    }

    return (
        <ToolboxButtonWithPopup
            ariaLabel = { t('transcribing.captionSettings') }
            icon = { IconArrowUp }
            iconDisabled = { false }
            onPopoverClose = { onClosePopover }
            onPopoverOpen = { onOpenPopover }
            popoverContent = { <CaptionSettingsPanel onClose = { onClosePopover } /> }
            visible = { popoverVisible }>
            { buttonEl }
        </ToolboxButtonWithPopup>
    );
}
