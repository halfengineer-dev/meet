import React from 'react';

import Dialog from '../../../base/ui/components/web/Dialog';

import CaptionSettingsPanel from './CaptionSettingsPanel';

/**
 * Dialog wrapper around {@link CaptionSettingsPanel} used when opened from mobile/overflow controls.
 *
 * @returns {JSX.Element} Rendered caption settings dialog.
 */
export default function LanguageSelectorDialog() {
    return (
        <Dialog
            cancel = {{ hidden: true }}
            disableEnter = { true }
            ok = {{ hidden: true }}
            size = 'medium'
            titleKey = 'transcribing.captionSettings'>
            <CaptionSettingsPanel />
        </Dialog>
    );
}
