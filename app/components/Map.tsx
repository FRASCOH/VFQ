'use client';

import dynamic from 'next/dynamic';

const MapComponent = dynamic(() => import('./MapComponent'), {
  ssr: false,
  loading: () => (
    <div className="glass-card skeleton animate-pulse" style={{ height: '180px', borderRadius: 'var(--glass-radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <span className="spinner" />
    </div>
  )
});

export default MapComponent;
