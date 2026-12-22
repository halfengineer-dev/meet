import { create } from 'zustand';

interface DeviceState {
  isConnected: boolean;
  isInternetReachable: boolean;
  connectionType: string;
  setNetworkState: (state: {
    isConnected: boolean;
    isInternetReachable: boolean;
    connectionType: string;
  }) => void;
}

export const useDeviceStore = create<DeviceState>(set => ({
  isConnected: true,
  isInternetReachable: true,
  connectionType: 'unknown',
  setNetworkState: state => set(state),
}));
