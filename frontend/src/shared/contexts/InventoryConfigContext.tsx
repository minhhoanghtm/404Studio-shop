import React, { createContext, useContext } from 'react';
import type { InventoryConfig } from '@/shared/api/inventoryApi';

export interface InventoryConfigContextValue {
  config: InventoryConfig;
  loading: boolean;
  remoteWriteRequired: boolean;
  remoteWriteConfirmed: boolean;
  setRemoteWriteConfirmed: (val: boolean) => void;
  remoteWriteBlocked: boolean;
}

const DEFAULT_CONFIG: InventoryConfig = {
  enabled: false,
  remoteDatabase: false,
  allowRemoteWrites: false,
  lowStockThreshold: 5,
  environment: 'development',
};

export const InventoryConfigContext = createContext<InventoryConfigContextValue>({
  config: DEFAULT_CONFIG,
  loading: false,
  remoteWriteRequired: false,
  remoteWriteConfirmed: false,
  setRemoteWriteConfirmed: () => {},
  remoteWriteBlocked: false,
});

export function useInventoryConfig(): InventoryConfigContextValue {
  return useContext(InventoryConfigContext);
}
