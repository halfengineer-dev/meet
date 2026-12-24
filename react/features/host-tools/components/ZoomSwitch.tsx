import React, { useCallback } from 'react';

interface IZoomSwitchProps {
    ariaLabel: string;
    checked: boolean;
    disabled?: boolean;
    onChange: (checked: boolean) => void;
}

/**
 * Zoom-style pill toggle switch.
 *
 * @returns {ReactElement}
 */
const ZoomSwitch: React.FC<IZoomSwitchProps> = ({ ariaLabel, checked, disabled, onChange }) => {
    const handleClick = useCallback(() => {
        if (!disabled) {
            onChange(!checked);
        }
    }, [ checked, disabled, onChange ]);

    return (
        <button
            aria-checked = { checked }
            aria-label = { ariaLabel }
            className = { `zoom-switch${checked ? ' is-checked' : ''}${disabled ? ' is-disabled' : ''}` }
            disabled = { disabled }
            onClick = { handleClick }
            role = 'switch'
            type = 'button'>
            <span className = 'zoom-switch-thumb' />
        </button>
    );
};

export default ZoomSwitch;
