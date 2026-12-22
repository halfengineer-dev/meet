import React from 'react';

import { IProps as AbstractButtonProps } from '../../../base/toolbox/components/AbstractButton';

import HangupMenuButton from './HangupMenuButton';

const HangupContainerButtons = (props: AbstractButtonProps) => (

    // Always show the blurred End/Leave/Cancel confirmation overlay when End is tapped.
    // @ts-ignore
    <HangupMenuButton { ...props } />
);

export default HangupContainerButtons;
