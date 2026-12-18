/*
  Avatado site configuration: every replaceable asset and link lives here.
  Change a value here, not in index.html.

  Empty values are fine: the page shows a designed fallback and never a placeholder label.
*/
window.AVATADO_CONFIG = {
  // Installer link. Empty = the Download buttons go to the #download section.
  downloadUrl: '',

  contactEmail: 'hello@avatado.com',

  // Community links (empty = hidden).
  links: {
    discord: '',
    youtube: '',
    x: ''
  },

  // The mascot. Until the official character arrives, the live stand-in is built from the official mark.
  mascot: {
    // Pre-rendered image of the official character (PNG/WebP with transparency), shown at once and as the no-WebGL fallback.
    poster: '',
    // Web-optimised GLB (Meshopt or Draco geometry, KTX2 textures, ~1-4 MB). Empty = stand-in.
    model: '',
    // Optional: real morph-target names per expression channel. Leave empty to auto-match ARKit-style names
    // (eyeBlinkLeft / eyeBlink_L, mouthSmileLeft, browInnerUp, jawOpen, ...).
    morphMap: {},
    // Optional: vertex indices on the face mesh for the tracking points, e.g. [{ name: 'browL', vertex: 1234 }].
    landmarks: [],
    // Camera framing for the 3D stage.
    camera: { fov: 28, position: [0, 0.15, 3.2], target: [0, 0.05, 0] }
  },

  // Full-width banner at the top. A muted loop that plays behind the headline
  // (MP4/WebM, 10-20 s, 1920x1080, under ~6-8 MB; keep the left-bottom area calm, the text sits there).
  // Empty = the live mascot in a studio shot.
  hero: {
    video: '',        // e.g. 'assets/media/hero.mp4'
    videoMobile: '',  // optional vertical cut for phones (4:5 or 9:16), e.g. 'assets/media/hero-mobile.mp4'
    poster: ''        // first frame as an image (JPG/WebP), shown while the video loads
  },

  // "The cast" group shot under the banner. Use ONE of these:
  //   image: one wide group picture of all characters together (PNG/WebP, ~2400-3200 px wide; transparent background looks best)
  //   video: a group loop instead of a picture
  // Leave both empty to build the lineup from the characters list below.
  cast: {
    image: '',
    video: '',
    alt: 'The Avatado characters together'
  },

  // Videos section + "Watch the demo" button.
  //   kind:    'demo' or 'tutorial'
  //   src:     a YouTube link (watch / youtu.be / shorts) or a local .mp4 file. Empty = listed as "Soon".
  //   topic:   tutorial group, shown as a filter (e.g. 'Getting started', 'Streaming')
  //   poster:  optional thumbnail; YouTube thumbnails are used automatically
  // The first demo with a src is the one "Watch the demo" plays.
  // The titles below are suggestions: rename, reorder or delete them.
  videos: [
    { kind: 'demo', title: 'Avatado in 60 seconds', src: '', duration: '' },
    { kind: 'demo', title: 'Face, hands and fingers from one webcam', src: '', duration: '' },
    { kind: 'demo', title: 'Fur and hair in motion', src: '', duration: '' },
    { kind: 'demo', title: 'Live in OBS with a transparent background', src: '', duration: '' },

    { kind: 'tutorial', topic: 'Getting started', title: 'Install and first launch', src: '', duration: '' },
    { kind: 'tutorial', topic: 'Getting started', title: 'Calibrate your face', src: '', duration: '' },
    { kind: 'tutorial', topic: 'Tracking', title: 'Hand and finger tracking', src: '', duration: '' },
    { kind: 'tutorial', topic: 'Streaming', title: 'OBS with Spout2 (transparent)', src: '', duration: '' },
    { kind: 'tutorial', topic: 'Recording', title: 'Record a video with sound', src: '', duration: '' },
    { kind: 'tutorial', topic: 'Tips', title: 'Hotkeys and game mode', src: '', duration: '' }
  ],

  // Characters for the lineup (used when cast.image / cast.video are empty).
  // Each image: a cut-out render with a transparent background, full body or bust, same camera height for all.
  // The middle entry stands in front; hover shows the name.
  // { name: 'Pip', role: 'Starter avatar', image: 'assets/media/characters/pip.webp' }
  characters: []
};
