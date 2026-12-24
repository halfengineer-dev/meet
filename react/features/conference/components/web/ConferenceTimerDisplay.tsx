import React from 'react';
import { makeStyles } from 'tss-react/mui';

import { IDisplayProps } from '../ConferenceTimer';

const useStyles = makeStyles()(() => {
    return {
        timer: {
            display: 'inline-flex',
            alignItems: 'center',
            height: '30px',
            padding: '0 10px',
            borderRadius: '8px',
            border: '1px solid rgba(255, 255, 255, 0.08)',
            backgroundColor: 'rgba(24, 24, 26, 0.68)',
            backdropFilter: 'blur(8px)',
            color: '#E4E4E7',
            fontSize: '12.5px',
            fontWeight: 500,
            fontVariantNumeric: 'tabular-nums',
            lineHeight: '16px',
            boxSizing: 'border-box',
            whiteSpace: 'nowrap',

            '@media (max-width: 300px)': {
                display: 'none'
            }
        }
    };
});

/**
 * Returns web element to be rendered.
 *
 * @returns {ReactElement}
 */
export default function ConferenceTimerDisplay({ timerValue, textStyle: _textStyle }: IDisplayProps) {
    const { classes } = useStyles();

    return (
        <span className = { classes.timer }>{ timerValue }</span>
    );
}
