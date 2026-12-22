import React, { useEffect, useState } from 'react';
import { makeStyles } from 'tss-react/mui';

import { LASER_FADE_TIMEOUT_MS } from '../../constants';
import { normalizedToCanvasPoint } from '../../functions';
import { ILaserPointerState, IVideoContentRect } from '../../types';

interface IProps {
    localParticipantId?: string;
    pointers: Record<string, ILaserPointerState>;
    rect: IVideoContentRect;
}

const useStyles = makeStyles()(() => ({
    layer: {
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
        zIndex: 4
    },
    pointerNode: {
        position: 'absolute',
        top: 0,
        left: 0,
        pointerEvents: 'none',
        transition: 'transform 45ms linear, opacity 240ms ease-out',
        willChange: 'transform, opacity'
    },
    dotOuter: {
        width: '26px',
        height: '26px',
        marginLeft: '-13px',
        marginTop: '-13px',
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
    },
    dotCore: {
        width: '10px',
        height: '10px',
        borderRadius: '50%',
        backgroundColor: '#FFFFFF',
        boxShadow: '0 0 8px 2px rgba(255, 59, 48, 0.95)'
    },
    label: {
        position: 'absolute',
        left: '14px',
        top: '-4px',
        padding: '2px 7px',
        borderRadius: '6px',
        backgroundColor: 'rgba(18, 20, 24, 0.88)',
        border: '1px solid rgba(255, 255, 255, 0.16)',
        color: '#FFFFFF',
        fontSize: '11px',
        fontWeight: 600,
        lineHeight: '14px',
        whiteSpace: 'nowrap',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.35)'
    }
}));

/**
 * Renders animated spotlight / laser pointers above the annotation canvas without
 * saving transient pointer paths into the permanent drawing history.
 *
 * @param {IProps} props - Component props.
 * @returns {ReactElement | null}
 */
const LaserPointerLayer: React.FC<IProps> = ({ localParticipantId, pointers, rect }) => {
    const { classes } = useStyles();
    const [ now, setNow ] = useState(() => Date.now());
    const pointerList = Object.values(pointers);

    useEffect(() => {
        if (!pointerList.length) {
            return;
        }

        const timer = window.setInterval(() => {
            setNow(Date.now());
        }, 120);

        return () => window.clearInterval(timer);
    }, [ pointerList.length ]);

    if (!pointerList.length) {
        return null;
    }

    return (
        <div
            aria-hidden = 'true'
            className = { classes.layer }>
            {pointerList.map(pointer => {
                const age = now - pointer.updatedAt;

                if (age > LASER_FADE_TIMEOUT_MS) {
                    return null;
                }

                const pos = normalizedToCanvasPoint({ x: pointer.x, y: pointer.y }, rect);
                const fadeStart = LASER_FADE_TIMEOUT_MS * 0.55;
                const opacity = age <= fadeStart
                    ? 1
                    : Math.max(0, 1 - ((age - fadeStart) / (LASER_FADE_TIMEOUT_MS - fadeStart)));
                const color = pointer.color || '#FF3B30';
                const isRemote = pointer.participantId !== localParticipantId;

                return (
                    <div
                        className = { classes.pointerNode }
                        key = { pointer.participantId }
                        style = {{
                            opacity,
                            transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`
                        }}>
                        <div
                            className = { classes.dotOuter }
                            style = {{
                                background: `radial-gradient(circle, ${color}B8 0%, ${color}40 52%, transparent 74%)`
                            }}>
                            <div
                                className = { classes.dotCore }
                                style = {{
                                    boxShadow: `0 0 10px 3px ${color}`
                                }} />
                        </div>
                        {isRemote && pointer.name && (
                            <span className = { classes.label }>
                                {pointer.name}
                            </span>
                        )}
                    </div>
                );
            })}
        </div>
    );
};

export default LaserPointerLayer;
