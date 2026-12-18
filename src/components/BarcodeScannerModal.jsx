import { useEffect, useRef, useState } from 'react';
import { X, Camera } from 'lucide-react';

const BarcodeScannerModal = ({ onDetected, onClose }) => {
  const videoRef = useRef(null);
  const detectedRef = useRef(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let stream = null;
    let rafId = null;
    let active = true;

    const startScanner = async () => {
      if (!('BarcodeDetector' in window)) {
        setError('Camera barcode scanner is supported on Android / Chrome mobile. On desktop, please use a USB barcode scanner.');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' }
        });
        if (!active) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const detector = new window.BarcodeDetector({
          formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code']
        });

        const scanFrame = async () => {
          if (!active || !videoRef.current) return;
          if (videoRef.current.readyState >= 2) {
            try {
              const barcodes = await detector.detect(videoRef.current);
              if (!detectedRef.current && barcodes.length > 0 && barcodes[0].rawValue) {
                detectedRef.current = true;
                onDetected(barcodes[0].rawValue);
                return;
              }
            } catch {
              // ignore transient frame read errors
            }
          }
          rafId = requestAnimationFrame(scanFrame);
        };
        rafId = requestAnimationFrame(scanFrame);
      } catch (err) {
        setError('Camera permission denied or unavailable: ' + err.message);
      }
    };

    startScanner();

    return () => {
      active = false;
      if (rafId) cancelAnimationFrame(rafId);
      if (stream) stream.getTracks().forEach(t => t.stop());
    };
  }, [onDetected]);

  return (
    <div style={{
      position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
      backgroundColor: 'rgba(0,0,0,0.7)', zIndex: 1100,
      display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(4px)'
    }}>
      <div className="glass-panel" style={{ width: '92%', maxWidth: '420px', padding: '1.5rem', background: 'var(--surface-solid)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Camera size={20} color="var(--primary-color)" /> Scan Barcode
          </h3>
          <button className="btn" style={{ padding: '0.2rem' }} onClick={onClose}><X size={20} /></button>
        </div>

        {error ? (
          <div style={{ padding: '1rem', background: 'rgba(239,68,68,0.1)', color: 'var(--danger-color)', borderRadius: '8px', fontSize: '0.9rem' }}>
            {error}
          </div>
        ) : (
          <div style={{ position: 'relative', borderRadius: '8px', overflow: 'hidden', background: '#000' }}>
            <video ref={videoRef} playsInline muted style={{ width: '100%', display: 'block', maxHeight: '300px', objectFit: 'cover' }} />
            <div style={{ position: 'absolute', inset: '25% 10%', border: '2px solid #10b981', borderRadius: '8px', pointerEvents: 'none' }} />
          </div>
        )}
        <p style={{ margin: '0.8rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)', textAlign: 'center' }}>
          Point camera at the medicine barcode or batch QR code.
        </p>
      </div>
    </div>
  );
};

export default BarcodeScannerModal;
