import { Mic, MicOff } from 'lucide-react';
import React from 'react';
import { makeStyles } from 'tss-react/mui';

const useStyles = makeStyles()(() => {
    return {
        badge: {
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            background: 'rgba(18, 18, 20, 0.72)',
            backdropFilter: 'blur(6px)',
            borderRadius: '6px',
            color: '#FFFFFF',
            fontSize: '12px',
            fontWeight: 500,
            lineHeight: '16px',
            maxWidth: '280px',
            overflow: 'hidden',
            padding: '5px 10px',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
        },
        micMuted: {
            color: '#F25056',
            flexShrink: 0
        },
        micActive: {
            color: '#4ADE80',
            flexShrink: 0
        },
        nameText: {
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
        }
    };
});

/**
 * Component that displays a Zoom-style bottom-left participant name badge.
 *
 * @param {Props} props - The props of the component.
 * @returns {ReactElement}
 */
const DisplayNameBadge: React.FC<{ isAudioMuted?: boolean; name: string; }> = ({ isAudioMuted, name }) => {
    const { classes } = useStyles();

    return (
        <div className = { classes.badge }>
            {isAudioMuted !== undefined && (
                isAudioMuted
                    ? <MicOff
                        className = { classes.micMuted }
                        size = { 13 } />
                    : <Mic
                        className = { classes.micActive }
                        size = { 13 } />
            )}
            <span className = { classes.nameText }>{ name }</span>
        </div>
    );
};

export default DisplayNameBadge;
