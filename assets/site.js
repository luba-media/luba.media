/* luba.media: two small pieces of motion. No tracking, no storage, no third parties.
   Both stop when off screen and never start when the visitor prefers reduced motion. */
(function () {
  'use strict';
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');

  // Calls draw(seconds) on every frame while el is visible and motion is allowed.
  function loop(el, draw) {
    var seen = false, raf = 0, clock = 0, last = 0;
    function frame(now) {
      clock += Math.min(now - last, 100) / 1000;
      last = now;
      draw(clock);
      raf = requestAnimationFrame(frame);
    }
    function update() {
      var run = seen && !still.matches;
      if (run && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); }
      if (!run && raf) { cancelAnimationFrame(raf); raf = 0; }
    }
    new IntersectionObserver(function (entries) {
      seen = entries[entries.length - 1].isIntersecting;
      update();
    }).observe(el);
    if (still.addEventListener) still.addEventListener('change', update);
  }

  // Hero: the clouds in the still picture drift slowly; the roofs stay put.
  function sky(img, canvas) {
    var gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) return;
    var vs = 'attribute vec2 p;varying vec2 v;uniform vec2 s,o;void main(){v=vec2(p.x,1.-p.y)*s+o;gl_Position=vec4(p*2.-1.,0.,1.);}';
    var fs = 'precision highp float;varying vec2 v;uniform sampler2D t;uniform float c;' +
      'float r(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}' +
      'void main(){' +
      // 1 in the open sky, 0 at the roofs and around the tower
      'float m=1.-smoothstep(.66,.79,v.y);' +
      'm*=1.-smoothstep(.06,.025,abs(v.x-.789))*smoothstep(.66,.72,v.y);' +
      'vec2 f=vec2(-.052,.007)*m*(.55+.45*sin(v.y*19.+v.x*4.));' +
      'float a=fract(c),b=fract(c+.5);' +
      'vec3 A=texture2D(t,v+f*(a-.5)).rgb,B=texture2D(t,v+f*(b-.5)).rgb;' +
      'vec3 k=mix(A,B,abs(a*2.-1.));' +
      'k+=(r(gl_FragCoord.xy)-.5)/200.;' + // fine grain, hides colour banding
      'gl_FragColor=vec4(k,1.);}';
    function shader(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
    var pr = gl.createProgram();
    gl.attachShader(pr, shader(gl.VERTEX_SHADER, vs));
    gl.attachShader(pr, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    var loc = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    var uS = gl.getUniformLocation(pr, 's'), uO = gl.getUniformLocation(pr, 'o'), uC = gl.getUniformLocation(pr, 'c');

    // Same crop as the CSS object-fit: cover + object-position of the picture below.
    function fit() {
      var w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * d); canvas.height = Math.round(h * d);
      gl.viewport(0, 0, canvas.width, canvas.height);
      var k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      var sx = w / (img.naturalWidth * k), sy = h / (img.naturalHeight * k);
      var pos = getComputedStyle(img).objectPosition.split(' ').map(parseFloat);
      gl.uniform2f(uS, sx, sy);
      gl.uniform2f(uO, (1 - sx) * pos[0] / 100, (1 - sy) * pos[1] / 100);
    }
    function draw(t) {
      gl.uniform1f(uC, t / 18);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      canvas.classList.add('on');
    }
    var now = 0;
    fit();
    new ResizeObserver(function () { fit(); if (canvas.classList.contains('on')) draw(now); }).observe(canvas);
    canvas.addEventListener('webglcontextlost', function () { canvas.style.display = 'none'; });
    loop(canvas, function (t) { now = t; draw(t); });
  }
  var img = document.querySelector('.sky img'), canvas = document.querySelector('.sky canvas');
  if (img && canvas && window.IntersectionObserver && window.ResizeObserver) {
    img.decode().then(function () { sky(img, canvas); }).catch(function () {});
  }

  // Roundabout: two cars on opposite sides follow the same kind of route, two circle the inner lane.
  var road = document.getElementById('roundabout');
  if (road && window.IntersectionObserver) {
    var route = road.querySelector('#route'), trail = road.querySelector('#trail');
    var len = route.getTotalLength(), lap = 15;
    var cars = road.querySelectorAll('[data-route]'), ring = road.querySelectorAll('[data-ring]');
    var place = function (t) {
      var d = (t / lap + .52) % 1 * len;
      var a = route.getPointAtLength(Math.max(d - 1, 0)), b = route.getPointAtLength(Math.min(d + 1, len));
      var deg = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      cars.forEach(function (c) {
        c.setAttribute('transform', 'rotate(' + c.dataset.route + ') translate(' + (a.x + b.x) / 2 + ' ' + (a.y + b.y) / 2 + ') rotate(' + deg + ')');
      });
      trail.setAttribute('stroke-dasharray', d + ' ' + len);
      ring.forEach(function (c) { c.setAttribute('transform', 'rotate(' + (+c.dataset.ring - t * 19) + ') translate(170 0) rotate(-90)'); });
    };
    place(0);
    loop(road, place);
  }
})();
