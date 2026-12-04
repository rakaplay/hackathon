import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

function touchDistance(t1, t2) {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

export default function PhotoCarouselModal({ images, initialIndex = 0, onClose }) {
  const [index, setIndex] = useState(initialIndex);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const gestureRef = useRef({
    mode: null,
    startDist: 0,
    startScale: 1,
    startX: 0,
    startY: 0,
    startOffX: 0,
    startOffY: 0,
    lastTap: 0,
    swipeDeltaX: 0,
  });

  useEffect(() => {
    setIndex(initialIndex);
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }, [initialIndex, images]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!images || !images.length) return null;

  const current = images[index] || images[0];

  function resetZoom() {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }

  function go(delta) {
    if (images.length <= 1) return;
    setIndex((prev) => (prev + delta + images.length) % images.length);
    resetZoom();
  }

  function handleTouchStart(e) {
    const g = gestureRef.current;
    if (e.touches.length === 2) {
      g.mode = 'pinch';
      g.startDist = touchDistance(e.touches[0], e.touches[1]);
      g.startScale = scale;
      return;
    }
    if (e.touches.length === 1) {
      const now = Date.now();
      if (now - g.lastTap < 280) {
        g.lastTap = 0;
        if (scale > 1) resetZoom();
        else setScale(2.5);
        return;
      }
      g.lastTap = now;
      g.startX = e.touches[0].clientX;
      g.startY = e.touches[0].clientY;
      g.startOffX = offset.x;
      g.startOffY = offset.y;
      g.swipeDeltaX = 0;
      g.mode = scale > 1 ? 'pan' : 'swipe';
    }
  }

  function handleTouchMove(e) {
    const g = gestureRef.current;
    if (e.touches.length === 2 && g.mode === 'pinch' && g.startDist > 0) {
      const dist = touchDistance(e.touches[0], e.touches[1]);
      const next = Math.min(4, Math.max(1, g.startScale * (dist / g.startDist)));
      setScale(next);
      if (next <= 1.02) setOffset({ x: 0, y: 0 });
      return;
    }
    if (e.touches.length === 1) {
      const dx = e.touches[0].clientX - g.startX;
      const dy = e.touches[0].clientY - g.startY;
      if (g.mode === 'pan' && scale > 1) {
        setOffset({ x: g.startOffX + dx, y: g.startOffY + dy });
      } else if (g.mode === 'swipe') {
        g.swipeDeltaX = dx;
      }
    }
  }

  function handleTouchEnd(e) {
    const g = gestureRef.current;
    if (g.mode === 'swipe' && e.touches.length === 0 && scale <= 1.05) {
      if (g.swipeDeltaX > 55) go(-1);
      else if (g.swipeDeltaX < -55) go(1);
    }
    if (e.touches.length === 0) {
      g.mode = null;
      if (scale <= 1.05) resetZoom();
    }
  }

  function handleWheel(e) {
    if (e.ctrlKey || e.metaKey || scale > 1) {
      e.preventDefault();
      const next = Math.min(4, Math.max(1, scale - e.deltaY * 0.004));
      setScale(next);
      if (next <= 1.02) setOffset({ x: 0, y: 0 });
    }
  }

  return createPortal(
    <div
      className="photo-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Просмотр фото"
      onClick={onClose}
    >
      <div className="photo-lightbox-top" onClick={(e) => e.stopPropagation()}>
        <span className="photo-lightbox-counter">
          {index + 1} / {images.length}
        </span>
        <div className="row" style={{ gap: 6 }}>
          <button
            type="button"
            className="small icon-btn photo-lightbox-btn"
            aria-label="Уменьшить"
            onClick={() => {
              const next = Math.max(1, Number((scale - 0.5).toFixed(2)));
              setScale(next);
              if (next <= 1) setOffset({ x: 0, y: 0 });
            }}
          >
            <span className="md-icon">zoom_out</span>
          </button>
          <button
            type="button"
            className="small icon-btn photo-lightbox-btn"
            aria-label="Увеличить"
            onClick={() => setScale((s) => Math.min(4, Number((s + 0.5).toFixed(2))))}
          >
            <span className="md-icon">zoom_in</span>
          </button>
          <button
            type="button"
            className="small icon-btn photo-lightbox-btn"
            aria-label="Закрыть просмотр"
            onClick={onClose}
          >
            <span className="md-icon">close</span>
          </button>
        </div>
      </div>

      <div
        className="photo-lightbox-stage"
        onClick={(e) => e.stopPropagation()}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onWheel={handleWheel}
        onDoubleClick={() => (scale > 1 ? resetZoom() : setScale(2.5))}
      >
        {images.length > 1 && (
          <button
            type="button"
            className="icon-btn photo-lightbox-nav prev"
            aria-label="Предыдущее фото"
            onClick={() => go(-1)}
          >
            <span className="md-icon">chevron_left</span>
          </button>
        )}

        <img
          src={current.file_url || current}
          alt={`Вложение ${index + 1}`}
          className="photo-lightbox-img"
          draggable={false}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
          }}
        />

        {images.length > 1 && (
          <button
            type="button"
            className="icon-btn photo-lightbox-nav next"
            aria-label="Следующее фото"
            onClick={() => go(1)}
          >
            <span className="md-icon">chevron_right</span>
          </button>
        )}
      </div>

      {images.length > 1 && (
        <div className="photo-lightbox-dots" onClick={(e) => e.stopPropagation()}>
          {images.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Фото ${i + 1}`}
              className={`photo-lightbox-dot ${i === index ? 'active' : ''}`}
              onClick={() => {
                setIndex(i);
                resetZoom();
              }}
            />
          ))}
        </div>
      )}
    </div>,
    document.body
  );
}
