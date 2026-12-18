import { useEffect, useState } from 'react';
import { ref, onValue } from 'firebase/database';
import { db } from '../lib/firebase';
import { DownloadCloud, X } from 'lucide-react';

export const APP_VERSION = '1.0.5';
export const GITHUB_REPO = 'immushup-cmyk/PharmaSys-App';

export function isNewerVersion(latest, current = APP_VERSION) {
  if (!latest) return false;
  const a = String(latest).replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const b = String(current).replace(/^v/i, '').split('.').map(n => parseInt(n, 10) || 0);
  const len = Math.max(a.length, b.length);
  for (let i = 0; i < len; i++) {
    const x = a[i] || 0;
    const y = b[i] || 0;
    if (x > y) return true;
    if (x < y) return false;
  }
  return false;
}

export async function fetchLatestGitHubUpdate() {
  try {
    const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' }
    });
    if (!res.ok) return null;
    const release = await res.json();
    const latestVersion = (release.tag_name || '').replace(/^v/i, '');
    if (!isNewerVersion(latestVersion, APP_VERSION)) return null;

    const assets = Array.isArray(release.assets) ? release.assets : [];
    const apkAsset = assets.find(a => a.name?.toLowerCase().endsWith('.apk'));
    const exeAsset = assets.find(a => a.name?.toLowerCase().endsWith('.exe'));

    return {
      latestVersion,
      apkUrl: apkAsset?.browser_download_url || release.html_url || '',
      exeUrl: exeAsset?.browser_download_url || release.html_url || '',
      notes: release.body || `PharmaSys v${latestVersion} is now available on GitHub.`,
      forceUpdate: false,
    };
  } catch {
    return null;
  }
}

const UpdateNotifier = () => {
  const [updateInfo, setUpdateInfo] = useState(null);
  const [dismissedVersion, setDismissedVersion] = useState('');

  useEffect(() => {
    let active = true;

    // 1. Check GitHub Releases automatically
    fetchLatestGitHubUpdate().then((ghUpdate) => {
      if (active && ghUpdate) {
        setUpdateInfo(prev => (prev && isNewerVersion(prev.latestVersion, ghUpdate.latestVersion)) ? prev : ghUpdate);
      }
    });

    // 2. Also listen to Firebase RTDB SuperAdmin push updates
    const updateRef = ref(db, 'appConfig/appUpdate');
    const unsub = onValue(updateRef, (snap) => {
      if (snap.exists()) {
        const fbUpdate = snap.val();
        if (isNewerVersion(fbUpdate.latestVersion, APP_VERSION)) {
          setUpdateInfo(fbUpdate);
        }
      }
    }, () => { });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  if (!updateInfo || !isNewerVersion(updateInfo.latestVersion, APP_VERSION)) {
    return null;
  }
  if (!updateInfo.forceUpdate && dismissedVersion === updateInfo.latestVersion) {
    return null;
  }

  const isElectron = !!(window.electron || window.require);
  const downloadUrl = isElectron ? (updateInfo.exeUrl || updateInfo.apkUrl) : updateInfo.apkUrl;

  return (
    <div className="no-print" style={{
      position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
      backgroundColor: 'rgba(0,0,0,0.6)', zIndex: 9999,
      display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(4px)'
    }}>
      <div className="glass-panel" style={{ width: '90%', maxWidth: '400px', padding: '1.8rem', background: 'var(--surface-solid)', textAlign: 'center' }}>
        {!updateInfo.forceUpdate && (
          <button
            onClick={() => setDismissedVersion(updateInfo.latestVersion)}
            style={{ position: 'absolute', right: '14px', top: '14px', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}
            aria-label="Close"
          >
            <X size={20} />
          </button>
        )}
        <div style={{ display: 'inline-flex', padding: '0.8rem', borderRadius: '50%', background: 'rgba(59, 130, 246, 0.12)', color: 'var(--primary-color)', marginBottom: '0.8rem' }}>
          <DownloadCloud size={32} />
        </div>
        <h2 style={{ margin: '0 0 0.4rem 0' }}>New Update Available!</h2>
        <div style={{ fontSize: '0.85rem', fontWeight: '700', color: 'var(--primary-color)', marginBottom: '0.8rem' }}>
          v{APP_VERSION} → v{updateInfo.latestVersion}
        </div>
        {updateInfo.notes && (
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginBottom: '1.4rem', lineHeight: 1.5, whiteSpace: 'pre-line' }}>
            {updateInfo.notes}
          </p>
        )}
        {downloadUrl ? (
          <button
            className="btn btn-primary"
            style={{ width: '100%', padding: '0.8rem', justifyContent: 'center' }}
            onClick={() => window.open(downloadUrl, '_blank')}
          >
            <DownloadCloud size={18} /> Download & Install Update
          </button>
        ) : (
          <p style={{ fontSize: '0.85rem', color: 'var(--warning-color)' }}>Contact admin for the latest installer.</p>
        )}
      </div>
    </div>
  );
};

export default UpdateNotifier;
