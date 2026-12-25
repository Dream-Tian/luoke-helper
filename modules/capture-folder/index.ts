import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type CaptureFolder = { uri: string; name: string };
export type CaptureFile = {
  uri: string;
  name: string;
  /** 字节数，提供方未给出时为 -1。 */
  size: number;
  /** 最后修改时间（毫秒），提供方未给出时为 0。 */
  modifiedAt: number;
};

type CaptureFolderModule = {
  pickFolder(): Promise<CaptureFolder | null>;
  scanFolder(uri: string): Promise<CaptureFile[]>;
  releaseFolder(uri: string): Promise<void>;
};

export default Platform.OS === 'android'
  ? requireOptionalNativeModule<CaptureFolderModule>('CaptureFolder')
  : null;
