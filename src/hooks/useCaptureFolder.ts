import { useCallback, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { File } from 'expo-file-system';
import type { CaptureFile } from '../../modules/capture-folder';
import {
  captureFolderAvailable, checkCaptureFolder, chooseCaptureFolder, forgetCaptureFolder,
  markCaptureImported, readStableCapture, sameCapture, verifyCapture,
  type CaptureStatus, type CaptureTarget,
} from '../capture-folder';
import { assertSnapshotAccount, peekLocalProfileStore } from '../local-profile-store';
import { parsePcapSnapshots, type PcapSnapshotResult } from '../pcap-snapshot';

/** 只让当前页面检测。离开页面或应用切到后台后，废弃尚未完成的检查。 */
export function useCaptureCheck(check: () => void, cancel: () => void) {
  useFocusEffect(useCallback(() => {
    if (!captureFolderAvailable) return;
    if (AppState.currentState !== 'background') check();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') check();
      else cancel();
    });
    return () => {
      listener.remove();
      cancel();
    };
  }, [check, cancel]));
}

const missing = {
  profile: '没有找到登录档案，请选择包含完整登录过程的文件。',
  eggs: '没有找到异色蛋背包数据。',
  glass: '没有找到炫彩精灵数据。',
};

export function useCapturePreview(
  target: CaptureTarget,
  onPreview: (result: PcapSnapshotResult | null) => void,
  busy: boolean,
  uid: string,
) {
  const [status, setStatus] = useState<CaptureStatus>({});
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  // 确认框可能跨越一次前后台切换。保留打开确认框时的文件，避免把 A 的数据记到 B 上。
  const [previewFile, setPreviewFile] = useState<CaptureFile>();
  const request = useRef(0);
  const selecting = useRef(false);
  const manual = useRef(false);
  const source = useRef<CaptureFile | undefined>(undefined);

  const show = useCallback((file?: CaptureFile, result?: PcapSnapshotResult) => {
    source.current = file;
    setPreviewFile(file);
    onPreview(result ?? null);
  }, [onPreview]);

  const cancel = useCallback(() => {
    request.current++;
    setWorking(false);
  }, []);

  const check = useCallback(async (force = false) => {
    if (selecting.current || busy || (!force && manual.current)) return;
    const id = ++request.current;
    const active = () => id === request.current;
    setWorking(true);
    setError('');
    try {
      const next = await checkCaptureFolder(target, uid, active, peekLocalProfileStore()?.profiles[uid]?.capturedAt);
      if (!active()) return;
      setStatus(next);
      const { file } = next;
      if (!force && file && sameCapture(source.current, file)) return;
      if (source.current) show();
      if (!file || (!force && !next.pending)) return;
      const bytes = await readStableCapture(file, active);
      if (!active()) return;
      const result = parsePcapSnapshots(bytes);
      if (!result[target]) {
        setError(result.warnings[0] ?? missing[target]);
        return;
      }
      assertSnapshotAccount(uid, result);
      manual.current = false;
      show(file, result);
    } catch (cause) {
      if (active()) setError(cause instanceof Error ? cause.message : '读取文件失败，请重新检测。');
    } finally {
      if (active()) setWorking(false);
    }
  }, [busy, show, target, uid]);

  useCaptureCheck(check, cancel);

  const configure = async (remove: boolean) => {
    if (selecting.current || busy) return;
    cancel();
    selecting.current = true;
    setWorking(true);
    try {
      if (remove) await forgetCaptureFolder();
      else if (!await chooseCaptureFolder()) return;
      if (source.current) show();
      if (remove) {
        setStatus({});
        setError('');
      } else {
        selecting.current = false;
        await check(manual.current);
      }
    } catch {
      setError(remove ? '取消授权失败，请重试。' : '无法保存授权，请重新选择文件夹。');
    } finally {
      selecting.current = false;
      setWorking(false);
    }
  };

  // 系统文件选择器也会触发回到前台，不能让它覆盖用户选的文件或正在编辑的 JSON。
  const manualInput = () => {
    manual.current = true;
    cancel();
    source.current = undefined;
    setPreviewFile(undefined);
    setError('');
  };
  const pickFile = async () => {
    if (selecting.current || working || busy) return null;
    selecting.current = true;
    try {
      const picked = await File.pickFileAsync();
      if (picked.canceled) return null;
      manualInput();
      return picked.result;
    } finally {
      selecting.current = false;
    }
  };

  const verify = async () => {
    try {
      if (previewFile) await verifyCapture(previewFile, target, uid);
      if (previewFile === source.current) return true;
    } catch {
      // 权限失效和文件变化都要求用户重新检查预览。
    }
    Alert.alert('请重新检测', '文件已变动或无法读取，本次没有写入。请等文件保存完毕后再读取。');
    return false;
  };

  const imported = async (targets: CaptureTarget[] = [target]) => {
    if (!previewFile) return;
    try {
      await markCaptureImported(previewFile, targets, uid);
      setStatus(previous => ({ ...previous, pending: false }));
    } catch {
      manual.current = true;
      setError('数据已更新，但未能保存导入标记，下次可能再次提示。');
    }
    show();
  };

  return {
    status, error, working, pickFile, manualInput, verify, imported, previewFile,
    choose: () => void configure(false),
    forget: () => void configure(true),
    refresh: () => void check(true),
  };
}
