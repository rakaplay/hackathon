export default function ExpressiveLoader({ size = 'md', contained = false, label = '' }) {
  return (
    <div
      className={`md-loader-wrap ${contained ? 'contained' : ''} size-${size}`}
      role="progressbar"
      aria-label={label || 'Загрузка'}
      aria-busy="true"
    >
      <div className="md-loader-container">
        <div className="md-loader-shape" aria-hidden="true" />
      </div>
      {label && <span className="muted md-loader-label">{label}</span>}
    </div>
  );
}
