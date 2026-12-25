import React, { useEffect, useRef, useState } from 'react';
import { Icon } from './Icons.jsx';

const driveFile = 'https://drive.google.com/file/d/1omh8aB-3RHfbj5dgq3o7oOXGB4IgbjHh';

export default function VideoWalkthrough({ videoSrc, posterSrc = import.meta.env.BASE_URL + 'assets/fixrelay-walkthrough-thumbnail-e29224b7c8de.webp' }) {
  const [requested, setRequested] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const [nearby, setNearby] = useState(false);
  const stage = useRef(null);
  const video = useRef(null);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setNearby(true); observer.disconnect(); }
    }, { rootMargin: '500px' });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!nearby || videoSrc) return;
    // Warm the Drive viewer's connection without loading its player before interaction.
    const connection = document.createElement('link');
    connection.rel = 'preconnect';
    connection.href = 'https://drive.google.com';
    document.head.append(connection);
    return () => connection.remove();
  }, [nearby, videoSrc]);

  function play() {
    setFailed(false);
    setRequested(true);
    if (videoSrc) {
      const player = video.current;
      if (!player.getAttribute('src') || player.error) player.src = videoSrc;
      player.play().catch(() => { setFailed(true); setRequested(false); });
    }
  }

  return <section className="walkthrough-card" aria-labelledby="walkthrough-heading">
    <div className="walkthrough-header">
      <h2 id="walkthrough-heading">FixRelay video walkthrough</h2>
      <a className="text-link" href={driveFile + '/view?usp=sharing'} target="_blank" rel="noopener noreferrer">Open in Google Drive <Icon name="external" size={16}/></a>
    </div>
    <div className="walkthrough-stage" ref={stage}>
      {videoSrc ? <video className="walkthrough-player" ref={video} poster={posterSrc} controls={playing} playsInline preload="none" tabIndex={playing ? 0 : -1} aria-label="FixRelay video walkthrough" onPlaying={() => setPlaying(true)} onError={() => { setFailed(true); setPlaying(false); setRequested(false); }}/>
        : requested && <iframe className="walkthrough-player" src={driveFile + '/preview'} title="FixRelay video walkthrough" width="1280" height="720" allow="autoplay; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" onLoad={() => setPlaying(true)}/>}
      {!playing && <div className="walkthrough-cover">
        {posterSrc && <img className="walkthrough-poster" src={posterSrc} alt="" width="1280" height="720" decoding="async" fetchPriority="high"/>}
        {!requested ? <button type="button" className="walkthrough-play" onClick={play} aria-label="Play FixRelay video walkthrough"><Icon name="play" size={28}/></button>
          : <span className="walkthrough-loading" role="status">Loading video…</span>}
        {failed && <p className="walkthrough-failure" role="alert">Playback could not start. Try again or open in Google Drive.</p>}
      </div>}
    </div>
  </section>;
}
