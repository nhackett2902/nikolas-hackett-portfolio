var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- sound: recorded typewriter keys from sounds/, with a synthesised fallback and bell ---------- */
var soundOn = true;
try { soundOn = localStorage.getItem('sound') !== 'off'; } catch (e) {}
var actx = null;
var noise = null;

// browsers only allow audio after a click or key press, so the context is made on first use
function audio() {
  if (!soundOn) return null;
  if (!actx) {
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    actx = new AC();
    noise = actx.createBuffer(1, Math.floor(actx.sampleRate * 0.5), actx.sampleRate);
    var data = noise.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    for (var name in raw) decode(name);
  }
  if (actx.state !== 'running' && !document.hidden) actx.resume();
  return actx;
}
// when the page is hidden (phone locked, tab switched) the sound is shut off completely,
// so nothing plays in the background and the phone has no reason to show a media player
document.addEventListener('visibilitychange', function () {
  if (document.hidden && actx && actx.state === 'running') actx.suspend();
});

// building blocks -------------------------------------------------
// a burst of filtered noise
function hiss(type, freq, q, vol, dur, delay) {
  var a = audio();
  if (!a || document.hidden) return;
  var t = a.currentTime + (delay || 0);
  var src = a.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = 0.8 + Math.random() * 0.4;
  var f = a.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq * (0.92 + Math.random() * 0.16);
  f.Q.value = q;
  var g = a.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  src.connect(f); f.connect(g); g.connect(a.destination);
  src.start(t, Math.random() * 0.25); src.stop(t + dur + 0.02);
}

// one key on a manual typewriter. It is all noise, no pitched tones: a typewriter is
// metal hitting paper over rubber, so the sound is a hard broadband crack with a short
// boxy body, not a note. In the order you hear it: the key going down, the typebar
// cracking against the platen, the mechanism rattling, and the bar dropping back.
function strike(vol, bright) {
  var v = vol * (0.85 + Math.random() * 0.3);
  var hit = 0.026 + Math.random() * 0.006;                       // typebar travel time
  hiss('bandpass', 2400, 1, v * 0.18, 0.008, 0);                 // key lever
  hiss('highpass', 1800 * bright, 0.5, v * 1.3, 0.005, hit);     // the crack itself
  hiss('bandpass', 1150 * bright, 3, v * 1.1, 0.032, hit);       // platen knock
  hiss('bandpass', 2700 * bright, 4, v * 0.8, 0.026, hit);       // body of the clack
  hiss('bandpass', 4400 * bright, 5, v * 0.5, 0.018, hit);
  hiss('lowpass', 260, 0.7, v * 1.6, 0.05, hit);                 // weight of the machine
  hiss('bandpass', 3300 * bright, 28, v * 0.9, 0.07, hit);       // faint ring of the typebar basket
  hiss('bandpass', 5600 * bright, 30, v * 0.5, 0.05, hit);
  hiss('highpass', 3500, 0.7, v * 0.12, 0.004, hit + 0.017 + Math.random() * 0.006); // linkage rattle
  hiss('highpass', 3000, 0.7, v * 0.08, 0.004, hit + 0.034 + Math.random() * 0.008);
  var back = hit + 0.07 + Math.random() * 0.02;                  // bar falling back into the basket
  hiss('bandpass', 1900, 2, v * 0.3, 0.014, back);
  hiss('lowpass', 400, 0.7, v * 0.35, 0.025, back);
}
// recorded typewriter sounds (sounds/*.wav). On the live site they are fetched and played
// through the same audio context as everything else: that starts instantly, costs almost
// nothing per key (so typing on a phone does not lag), and never shows up as a media
// player on the lock screen. <audio> elements do all three badly, so they are only used
// when the page is opened straight from a folder, where fetching files is not allowed.
// Until a file has loaded, or if it is missing, the synthesised version is used instead.
var samples = {};   // <audio> players, folder use only
var raw = {};       // fetched files waiting for the audio context
var buffers = {};   // decoded and ready to play
var fromFolder = location.protocol === 'file:' || !window.fetch;
var heard = false; // set once the visitor has clicked or typed; browsers block sound before that
function decode(name) {
  var data = raw[name];
  if (!data || !actx) return;
  delete raw[name];
  try {
    actx.decodeAudioData(data, function (buf) { buffers[name] = buf; }, function () {});
  } catch (e) {}
}
[['key', 5], ['space', 3], ['backspace', 3], ['return', 2]].forEach(function (s) {
  var name = s[0];
  if (!fromFolder) {
    fetch('sounds/' + name + '.wav')
      .then(function (r) { if (!r.ok) throw new Error('missing'); return r.arrayBuffer(); })
      .then(function (data) { raw[name] = data; decode(name); })
      .catch(function () {});
    return;
  }
  // a few players per sound, loaded ahead of time and used in turn, so fast typing can overlap itself
  for (var i = 0; i < s[1]; i++) {
    var el = new Audio();
    el.preload = 'auto';
    el.addEventListener('canplaythrough', function () {
      (samples[name] = samples[name] || { next: 0, els: [] }).els.push(this);
    }, { once: true });
    el.src = 'sounds/' + name + '.wav';
    el.load();
  }
});
function sample(name, vol, vary) {
  if (!soundOn || document.hidden) return false;
  if (!fromFolder) {
    var a = audio(); // also starts decoding on the first press
    if (!a || !buffers[name]) return false;
    var src = a.createBufferSource();
    src.buffer = buffers[name];
    // every strike a touch different in pitch, so repeated keys are not identical
    if (vary) src.playbackRate.value = 1 - vary + Math.random() * vary * 2;
    var g = a.createGain();
    g.gain.value = vol;
    src.connect(g); g.connect(a.destination);
    src.start();
    return true;
  }
  var set = samples[name];
  if (!set) return false;
  var el = set.els[set.next++ % set.els.length];
  try { el.currentTime = 0; } catch (e) {}
  el.volume = vol;
  if (vary) {
    // every strike a touch different in pitch, so repeated keys are not identical
    el.preservesPitch = false;
    el.playbackRate = 1 - vary + Math.random() * vary * 2;
  }
  var p = el.play();
  if (p && p.catch) p.catch(function () {});
  return true;
}
function keySound()      { if (!sample('key', 1, 0.05)) strike(0.3, 1); }
function clickSound()    { if (!sample('key', 0.85, 0.05)) strike(0.26, 0.9); }
function backSound()     { if (!sample('backspace', 1, 0.03)) strike(0.3, 1); }
function spaceSound()    { if (!sample('space', 1, 0.03)) synthSpace(); }
function returnSound()   { if (!sample('return', 0.4, 0)) synthReturn(); }
// the space bar: no typebar, just a dull thunk and the carriage escapement clicking on a notch
function synthSpace() {
  hiss('lowpass', 320, 0.7, 0.6, 0.06, 0);
  hiss('bandpass', 850, 2, 0.4, 0.04, 0);
  hiss('highpass', 2500, 0.7, 0.12, 0.005, 0.012);
  hiss('bandpass', 2100, 3, 0.14, 0.014, 0.085);
}
// carriage return: the lever catches, the carriage zips across on its ratchet, and lands
function synthReturn() {
  hiss('bandpass', 1200, 2, 0.3, 0.04, 0);
  for (var i = 0; i < 16; i++) hiss('highpass', 3500, 1, 0.05 + i * 0.004, 0.012, 0.05 + i * 0.019 - i * i * 0.0003);
  hiss('bandpass', 700, 1.5, 0.45, 0.09, 0.36);
  hiss('lowpass', 300, 0.7, 0.7, 0.08, 0.36);
  hiss('highpass', 2200, 0.6, 0.3, 0.006, 0.36);
}
// the margin bell: a small struck brass cup
function ding() {
  hiss('highpass', 5000, 0.7, 0.12, 0.01, 0);
  [[2217, 0.2, 1.7], [4460, 0.09, 1.1], [5930, 0.05, 0.7], [8120, 0.025, 0.4]].forEach(function (p) {
    var a = audio();
    if (!a) return;
    var t = a.currentTime;
    var osc = a.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = p[0];
    var g = a.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(p[1], t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
    osc.connect(g); g.connect(a.destination);
    osc.start(t); osc.stop(t + p[2] + 0.05);
  });
}

// a key strike on every link and button press (pointerdown, so it is heard before the page changes)
var struckAt = 0;
document.addEventListener('pointerdown', function (e) {
  heard = true;
  if (e.target.closest && e.target.closest('a, button')) { clickSound(); struckAt = Date.now(); }
});
// leaving the page stops its sound dead, so a link to another page on the site waits the
// last few hundredths of a second for the key strike to finish before it goes
document.addEventListener('click', function (e) {
  if (!soundOn || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  var link = e.target.closest && e.target.closest('a[href]');
  if (!link || link.target === '_blank' || link.hasAttribute('download')) return;
  if (link.protocol !== location.protocol || link.host !== location.host) return;
  if (link.pathname === location.pathname && link.hash) return; // a jump within this page
  var wait = 170 - (Date.now() - struckAt);
  if (wait <= 0) return;
  e.preventDefault();
  setTimeout(function () { location.href = link.href; }, wait);
});

// typing in the contact form
document.addEventListener('keydown', function (e) {
  if (!e.target.matches || !e.target.matches('.contact-form input, .contact-form textarea')) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  heard = true;
  if (e.key === 'Enter') { if (e.target.tagName === 'TEXTAREA') returnSound(); return; }
  if (e.key === ' ') { spaceSound(); return; }
  if (e.key === 'Backspace' || e.key === 'Delete') { backSound(); return; }
  if (e.key.length === 1) keySound();
});

// sound on / off, remembered between visits
var toggle = document.createElement('button');
toggle.type = 'button';
toggle.className = 'sound-toggle';
function labelToggle() {
  toggle.textContent = soundOn ? 'sound on' : 'sound off';
  toggle.setAttribute('aria-pressed', soundOn);
}
labelToggle();
toggle.addEventListener('click', function () {
  soundOn = !soundOn;
  try { localStorage.setItem('sound', soundOn ? 'on' : 'off'); } catch (e) {}
  labelToggle();
  if (soundOn) clickSound();
});
document.body.appendChild(toggle);

/* ---------- "work" dropdown: hover/focus is handled in CSS, this adds tap/click + Escape ---------- */
document.querySelectorAll('.work').forEach(function (item) {
  var button = item.querySelector('button');
  button.addEventListener('click', function (e) {
    e.stopPropagation();
    var open = item.classList.toggle('open');
    button.setAttribute('aria-expanded', open);
  });
  document.addEventListener('click', function () {
    item.classList.remove('open');
    button.setAttribute('aria-expanded', 'false');
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      item.classList.remove('open');
      button.setAttribute('aria-expanded', 'false');
      button.blur();
    }
  });
});

/* ---------- typewriter: the home page name and each page title get typed out a key at a time ---------- */
function typeOut(el, startMs, stepMs) {
  var text = el.textContent;
  el.setAttribute('aria-label', text);
  el.textContent = '';
  Array.from(text).forEach(function (ch, i) {
    var key = document.createElement('span');
    key.className = 'key';
    key.setAttribute('aria-hidden', 'true');
    key.textContent = ch;
    key.style.animationDelay = (startMs + i * stepMs) + 'ms';
    el.appendChild(key);
  });
}
if (!reduceMotion) {
  document.querySelectorAll('.shirt-title').forEach(function (el) {
    typeOut(el, 900, 70);
  });
  document.querySelectorAll('.page-title').forEach(function (el) { typeOut(el, 150, 65); });
}

/* ---------- text blocks fade up one after another ---------- */
document.querySelectorAll('.bio p, .scripts h2, .scripts h3, .scripts p, .contact .row, .contact-form, .resume-page, .resume-links, .reels > *, .side-photos a')
  .forEach(function (el, i) {
    el.classList.add('reveal');
    el.style.transitionDelay = Math.min(300 + i * 110, 1300) + 'ms';
  });

/* ---------- filmography: each film slides in from its side as you scroll down ---------- */
// each film's year is typed onto the timeline as the film scrolls into view
if (!reduceMotion) {
  document.querySelectorAll('.film .year').forEach(function (el) {
    var text = el.textContent;
    el.setAttribute('aria-label', text);
    el.textContent = '';
    Array.from(text).forEach(function (ch) {
      var key = document.createElement('span');
      key.className = 'ykey';
      key.setAttribute('aria-hidden', 'true');
      key.textContent = ch;
      el.appendChild(key);
    });
  });
}
function typeYear(film) {
  film.querySelectorAll('.ykey').forEach(function (key, i) {
    setTimeout(function () {
      key.classList.add('on');
      // only if sound is already running; scrolling alone is not allowed to start audio
      if (heard) keySound();
    }, 650 + i * 150);
  });
}

var reveals = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window) {
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('in');
        typeYear(entry.target);
        io.unobserve(entry.target);
      }
    });
  }, { threshold: 0.15 });
  reveals.forEach(function (el) { io.observe(el); });
} else {
  reveals.forEach(function (el) { el.classList.add('in'); typeYear(el); });
}

/* ---------- contact form ----------
   Sends to the Formspree address in the form's action without leaving the page,
   then clears the fields and says so underneath the button. */
var contactForm = document.querySelector('.contact-form');
if (contactForm) {
  contactForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var form = e.target;
    var button = form.querySelector('.submit-btn');
    var status = form.querySelector('.form-status');
    var originalText = button.textContent;
    ding();

    status.textContent = '';
    status.className = 'form-status';
    button.textContent = 'Sending...';
    button.disabled = true;
    fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } })
      .then(function (response) {
        if (!response.ok) throw new Error('Failed to send');
        form.reset();
        status.textContent = 'Message sent. Thank you, I’ll be in touch soon.';
        status.className = 'form-status sent';
      })
      .catch(function () {
        status.textContent = 'Sorry, the message didn’t send. Please try again, or email me directly.';
        status.className = 'form-status failed';
      })
      .then(function () {
        button.textContent = originalText;
        button.disabled = false;
      });
  });
}

/* ---------- filmography: the red line follows the scroll down the timeline ---------- */
var timeline = document.querySelector('.timeline');
if (timeline) {
  var drawLine = function () {
    var r = timeline.getBoundingClientRect();
    var p = (window.innerHeight * 0.6 - r.top) / r.height;
    timeline.style.setProperty('--progress', Math.max(0, Math.min(1, p)));
  };
  window.addEventListener('scroll', drawLine, { passive: true });
  window.addEventListener('resize', drawLine);
  drawLine();
}

/* ---------- photos: click to view large, click or Escape to close ---------- */
document.querySelectorAll('.shots a').forEach(function (link) {
  link.addEventListener('click', function (e) {
    e.preventDefault();
    var box = document.createElement('div');
    box.className = 'lightbox';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    var img = document.createElement('img');
    img.src = link.getAttribute('href');
    img.alt = link.querySelector('img').alt;
    var close = document.createElement('button');
    close.type = 'button';
    close.textContent = 'close';
    box.appendChild(img);
    box.appendChild(close);
    function shut() {
      box.remove();
      document.removeEventListener('keydown', onKey);
      link.focus();
    }
    function onKey(ev) { if (ev.key === 'Escape') shut(); }
    box.addEventListener('click', shut);
    document.addEventListener('keydown', onKey);
    document.body.appendChild(box);
    close.focus();
  });
});

/* ---------- reels: click the thumbnail to play the video in place ----------
   YouTube refuses to play inside a page opened straight from a folder, so there
   the thumbnail stays an ordinary link to YouTube. */
document.querySelectorAll('.reels a.reel[data-video]').forEach(function (link) {
  link.addEventListener('click', function (e) {
    if (location.protocol === 'file:') return;
    e.preventDefault();
    var frame = document.createElement('iframe');
    frame.src = 'https://www.youtube-nocookie.com/embed/' + link.getAttribute('data-video') + '?autoplay=1&rel=0';
    frame.title = link.getAttribute('data-title') || 'Reel';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    frame.allowFullscreen = true;
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    var holder = document.createElement('div');
    holder.className = 'reel';
    holder.appendChild(frame);
    link.replaceWith(holder);
    frame.focus();
  });
});

/* ---------- resume: "download" always saves the PDF ----------
   A plain download link is ignored by browsers when the page is opened straight from a folder,
   so the file is built in the page from js/resume-pdf.js and saved from there. */
document.querySelectorAll('.download-link').forEach(function (link) {
  link.addEventListener('click', function (e) {
    e.preventDefault();
    var name = link.getAttribute('download') || 'resume.pdf';
    function save() {
      var bin = atob(window.RESUME_PDF);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    }
    if (window.RESUME_PDF) { save(); return; }
    var s = document.createElement('script');
    s.src = 'js/resume-pdf.js?v=2';
    s.onload = save;
    s.onerror = function () { window.location.href = link.href; };
    document.head.appendChild(s);
  });
});
