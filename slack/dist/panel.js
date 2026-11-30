const it = (e, t) => e === t, Y = Symbol("solid-proxy"), Me = typeof Proxy == "function", lt = Symbol("solid-track"), Q = {
  equals: it
};
let Oe = Be;
const j = 1, Z = 2, Le = {
  owned: null,
  cleanups: null,
  context: null,
  owner: null
};
var p = null;
let oe = null, rt = null, k = null, S = null, L = null, se = 0;
function F(e, t) {
  const n = k, s = p, l = e.length === 0, o = t === void 0 ? s : t, r = l ? Le : {
    owned: null,
    cleanups: null,
    context: o ? o.context : null,
    owner: o
  }, i = l ? e : () => e(() => P(() => G(r)));
  p = r, k = null;
  try {
    return W(i, !0);
  } finally {
    k = n, p = s;
  }
}
function N(e, t) {
  t = t ? Object.assign({}, Q, t) : Q;
  const n = {
    value: e,
    observers: null,
    observerSlots: null,
    comparator: t.equals || void 0
  }, s = (l) => (typeof l == "function" && (l = l(n.value)), je(n, l));
  return [Re.bind(n), s];
}
function v(e, t, n) {
  const s = me(e, t, !1, j);
  K(s);
}
function Ie(e, t, n) {
  Oe = mt;
  const s = me(e, t, !1, j);
  (!n || !n.render) && (s.user = !0), L ? L.push(s) : K(s);
}
function x(e, t, n) {
  n = n ? Object.assign({}, Q, n) : Q;
  const s = me(e, t, !0, 0);
  return s.observers = null, s.observerSlots = null, s.comparator = n.equals || void 0, K(s), Re.bind(s);
}
function P(e) {
  if (k === null) return e();
  const t = k;
  k = null;
  try {
    return e();
  } finally {
    k = t;
  }
}
function ot(e) {
  Ie(() => P(e));
}
function J(e) {
  return p === null || (p.cleanups === null ? p.cleanups = [e] : p.cleanups.push(e)), e;
}
function at() {
  return p;
}
function ct(e, t) {
  const n = p, s = k;
  p = e, k = null;
  try {
    return W(t, !0);
  } catch (l) {
    pe(l);
  } finally {
    p = n, k = s;
  }
}
function ut(e, t) {
  const n = Symbol("context");
  return {
    id: n,
    Provider: wt(n),
    defaultValue: e
  };
}
function ft(e) {
  let t;
  return p && p.context && (t = p.context[e.id]) !== void 0 ? t : e.defaultValue;
}
function dt(e) {
  const t = x(e), n = x(() => ue(t()));
  return n.toArray = () => {
    const s = n();
    return Array.isArray(s) ? s : s != null ? [s] : [];
  }, n;
}
function Re() {
  if (this.sources && this.state)
    if (this.state === j) K(this);
    else {
      const e = S;
      S = null, W(() => te(this), !1), S = e;
    }
  if (k) {
    const e = this.observers;
    if (!e || e[e.length - 1] !== k) {
      const t = e ? e.length : 0;
      k.sources ? (k.sources.push(this), k.sourceSlots.push(t)) : (k.sources = [this], k.sourceSlots = [t]), e ? (e.push(k), this.observerSlots.push(k.sources.length - 1)) : (this.observers = [k], this.observerSlots = [k.sources.length - 1]);
    }
  }
  return this.value;
}
function je(e, t, n) {
  let s = e.value;
  return (!e.comparator || !e.comparator(s, t)) && (e.value = t, e.observers && e.observers.length && W(() => {
    for (let l = 0; l < e.observers.length; l += 1) {
      const o = e.observers[l], r = oe && oe.running;
      r && oe.disposed.has(o), (r ? !o.tState : !o.state) && (o.pure ? S.push(o) : L.push(o), o.observers && ze(o)), r || (o.state = j);
    }
    if (S.length > 1e6)
      throw S = [], new Error();
  }, !1)), t;
}
function K(e) {
  if (!e.fn) return;
  G(e);
  const t = se;
  ht(e, e.value, t);
}
function ht(e, t, n) {
  let s;
  const l = p, o = k;
  k = p = e;
  try {
    s = e.fn(t);
  } catch (r) {
    return e.pure && (e.state = j, e.owned && e.owned.forEach(G), e.owned = null), e.updatedAt = n + 1, pe(r);
  } finally {
    k = o, p = l;
  }
  (!e.updatedAt || e.updatedAt <= n) && (e.updatedAt != null && "observers" in e ? je(e, s) : e.value = s, e.updatedAt = n);
}
function me(e, t, n, s = j, l) {
  const o = {
    fn: e,
    state: s,
    updatedAt: null,
    owned: null,
    sources: null,
    sourceSlots: null,
    cleanups: null,
    value: t,
    owner: p,
    context: p ? p.context : null,
    pure: n
  };
  return p === null || p !== Le && (p.owned ? p.owned.push(o) : p.owned = [o]), o;
}
function ee(e) {
  if (e.state === 0) return;
  if (e.state === Z) return te(e);
  if (e.suspense && P(e.suspense.inFallback)) return e.suspense.effects.push(e);
  const t = [e];
  for (; (e = e.owner) && (!e.updatedAt || e.updatedAt < se); )
    e.state && t.push(e);
  for (let n = t.length - 1; n >= 0; n--)
    if (e = t[n], e.state === j)
      K(e);
    else if (e.state === Z) {
      const s = S;
      S = null, W(() => te(e, t[0]), !1), S = s;
    }
}
function W(e, t) {
  if (S) return e();
  let n = !1;
  t || (S = []), L ? n = !0 : L = [], se++;
  try {
    const s = e();
    return gt(n), s;
  } catch (s) {
    n || (L = null), S = null, pe(s);
  }
}
function gt(e) {
  if (S && (Be(S), S = null), e) return;
  const t = L;
  L = null, t.length && W(() => Oe(t), !1);
}
function Be(e) {
  for (let t = 0; t < e.length; t++) ee(e[t]);
}
function mt(e) {
  let t, n = 0;
  for (t = 0; t < e.length; t++) {
    const s = e[t];
    s.user ? e[n++] = s : ee(s);
  }
  for (t = 0; t < n; t++) ee(e[t]);
}
function te(e, t) {
  e.state = 0;
  for (let n = 0; n < e.sources.length; n += 1) {
    const s = e.sources[n];
    if (s.sources) {
      const l = s.state;
      l === j ? s !== t && (!s.updatedAt || s.updatedAt < se) && ee(s) : l === Z && te(s, t);
    }
  }
}
function ze(e) {
  for (let t = 0; t < e.observers.length; t += 1) {
    const n = e.observers[t];
    n.state || (n.state = Z, n.pure ? S.push(n) : L.push(n), n.observers && ze(n));
  }
}
function G(e) {
  let t;
  if (e.sources)
    for (; e.sources.length; ) {
      const n = e.sources.pop(), s = e.sourceSlots.pop(), l = n.observers;
      if (l && l.length) {
        const o = l.pop(), r = n.observerSlots.pop();
        s < l.length && (o.sourceSlots[r] = s, l[s] = o, n.observerSlots[s] = r);
      }
    }
  if (e.tOwned) {
    for (t = e.tOwned.length - 1; t >= 0; t--) G(e.tOwned[t]);
    delete e.tOwned;
  }
  if (e.owned) {
    for (t = e.owned.length - 1; t >= 0; t--) G(e.owned[t]);
    e.owned = null;
  }
  if (e.cleanups) {
    for (t = e.cleanups.length - 1; t >= 0; t--) e.cleanups[t]();
    e.cleanups = null;
  }
  e.state = 0;
}
function pt(e) {
  return e instanceof Error ? e : new Error(typeof e == "string" ? e : "Unknown error", {
    cause: e
  });
}
function pe(e, t = p) {
  throw pt(e);
}
function ue(e) {
  if (typeof e == "function" && !e.length) return ue(e());
  if (Array.isArray(e)) {
    const t = [];
    for (let n = 0; n < e.length; n++) {
      const s = ue(e[n]);
      if (Array.isArray(s))
        if (s.length < 32768) t.push.apply(t, s);
        else for (let l = 0; l < s.length; l++) t.push(s[l]);
      else
        t.push(s);
    }
    return t;
  }
  return e;
}
function wt(e, t) {
  return function(s) {
    let l;
    return v(() => l = P(() => (p.context = {
      ...p.context,
      [e]: s.value
    }, dt(() => s.children))), void 0), l;
  };
}
const kt = Symbol("fallback");
function _e(e) {
  for (let t = 0; t < e.length; t++) e[t]();
}
function bt(e, t, n = {}) {
  let s = [], l = [], o = [], r = 0, i = t.length > 1 ? [] : null;
  return J(() => _e(o)), () => {
    let a = e() || [], c = a.length, f, u;
    return a[lt], P(() => {
      let m, y, _, M, I, A, C, T, O;
      if (c === 0)
        r !== 0 && (_e(o), o = [], s = [], l = [], r = 0, i && (i = [])), n.fallback && (s = [kt], l[0] = F((re) => (o[0] = re, n.fallback())), r = 1);
      else if (r === 0) {
        for (l = new Array(c), u = 0; u < c; u++)
          s[u] = a[u], l[u] = F(d);
        r = c;
      } else {
        for (_ = new Array(c), M = new Array(c), i && (I = new Array(c)), A = 0, C = Math.min(r, c); A < C && s[A] === a[A]; A++) ;
        for (C = r - 1, T = c - 1; C >= A && T >= A && s[C] === a[T]; C--, T--)
          _[T] = l[C], M[T] = o[C], i && (I[T] = i[C]);
        for (m = /* @__PURE__ */ new Map(), y = new Array(T + 1), u = T; u >= A; u--)
          O = a[u], f = m.get(O), y[u] = f === void 0 ? -1 : f, m.set(O, u);
        for (f = A; f <= C; f++)
          O = s[f], u = m.get(O), u !== void 0 && u !== -1 ? (_[u] = l[f], M[u] = o[f], i && (I[u] = i[f]), u = y[u], m.set(O, u)) : o[f]();
        for (u = A; u < c; u++)
          u in _ ? (l[u] = _[u], o[u] = M[u], i && (i[u] = I[u], i[u](u))) : l[u] = F(d);
        l = l.slice(0, r = c), s = a.slice(0);
      }
      return l;
    });
    function d(m) {
      if (o[u] = m, i) {
        const [y, _] = N(u);
        return i[u] = _, t(a[u], y);
      }
      return t(a[u]);
    }
  };
}
function h(e, t) {
  return P(() => e(t || {}));
}
function q() {
  return !0;
}
const fe = {
  get(e, t, n) {
    return t === Y ? n : e.get(t);
  },
  has(e, t) {
    return t === Y ? !0 : e.has(t);
  },
  set: q,
  deleteProperty: q,
  getOwnPropertyDescriptor(e, t) {
    return {
      configurable: !0,
      enumerable: !0,
      get() {
        return e.get(t);
      },
      set: q,
      deleteProperty: q
    };
  },
  ownKeys(e) {
    return e.keys();
  }
};
function ae(e) {
  return (e = typeof e == "function" ? e() : e) ? e : {};
}
function yt() {
  for (let e = 0, t = this.length; e < t; ++e) {
    const n = this[e]();
    if (n !== void 0) return n;
  }
}
function U(...e) {
  let t = !1;
  for (let r = 0; r < e.length; r++) {
    const i = e[r];
    t = t || !!i && Y in i, e[r] = typeof i == "function" ? (t = !0, x(i)) : i;
  }
  if (Me && t)
    return new Proxy({
      get(r) {
        for (let i = e.length - 1; i >= 0; i--) {
          const a = ae(e[i])[r];
          if (a !== void 0) return a;
        }
      },
      has(r) {
        for (let i = e.length - 1; i >= 0; i--)
          if (r in ae(e[i])) return !0;
        return !1;
      },
      keys() {
        const r = [];
        for (let i = 0; i < e.length; i++) r.push(...Object.keys(ae(e[i])));
        return [...new Set(r)];
      }
    }, fe);
  const n = {}, s = /* @__PURE__ */ Object.create(null);
  for (let r = e.length - 1; r >= 0; r--) {
    const i = e[r];
    if (!i) continue;
    const a = Object.getOwnPropertyNames(i);
    for (let c = a.length - 1; c >= 0; c--) {
      const f = a[c];
      if (f === "__proto__" || f === "constructor") continue;
      const u = Object.getOwnPropertyDescriptor(i, f);
      if (!s[f])
        s[f] = u.get ? {
          enumerable: !0,
          configurable: !0,
          get: yt.bind(n[f] = [u.get.bind(i)])
        } : u.value !== void 0 ? u : void 0;
      else {
        const d = n[f];
        d && (u.get ? d.push(u.get.bind(i)) : u.value !== void 0 && d.push(() => u.value));
      }
    }
  }
  const l = {}, o = Object.keys(s);
  for (let r = o.length - 1; r >= 0; r--) {
    const i = o[r], a = s[i];
    a && a.get ? Object.defineProperty(l, i, a) : l[i] = a ? a.value : void 0;
  }
  return l;
}
function Fe(e, ...t) {
  const n = t.length;
  if (Me && Y in e) {
    const l = n > 1 ? t.flat() : t[0], o = /* @__PURE__ */ new Set(), r = t.map((i) => {
      const a = i.filter((c) => !o.has(c) && (o.add(c), !0));
      return new Proxy({
        get(c) {
          return a.includes(c) ? e[c] : void 0;
        },
        has(c) {
          return a.includes(c) && c in e;
        },
        keys() {
          return a.filter((c) => c in e);
        }
      }, fe);
    });
    return r.push(new Proxy({
      get(i) {
        return l.includes(i) ? void 0 : e[i];
      },
      has(i) {
        return l.includes(i) ? !1 : i in e;
      },
      keys() {
        return Object.keys(e).filter((i) => !l.includes(i));
      }
    }, fe)), r;
  }
  const s = [];
  for (let l = 0; l <= n; l++)
    s[l] = {};
  for (const l of Object.getOwnPropertyNames(e)) {
    let o = n;
    for (let a = 0; a < t.length; a++)
      if (t[a].includes(l)) {
        o = a;
        break;
      }
    const r = Object.getOwnPropertyDescriptor(e, l);
    !r.get && !r.set && r.enumerable && r.writable && r.configurable ? s[o][l] = r.value : Object.defineProperty(s[o], l, r);
  }
  return s;
}
const $t = (e) => `Stale read from <${e}>.`;
function ie(e) {
  const t = "fallback" in e && {
    fallback: () => e.fallback
  };
  return x(bt(() => e.each, e.children, t || void 0));
}
function $(e) {
  const t = e.keyed, n = x(() => e.when, void 0, void 0), s = t ? n : x(n, void 0, {
    equals: (l, o) => !l == !o
  });
  return x(() => {
    const l = s();
    if (l) {
      const o = e.children;
      return typeof o == "function" && o.length > 0 ? P(() => o(t ? l : () => {
        if (!P(s)) throw $t("Show");
        return n();
      })) : o;
    }
    return e.fallback;
  }, void 0, void 0);
}
const St = [
  "allowfullscreen",
  "async",
  "alpha",
  "autofocus",
  "autoplay",
  "checked",
  "controls",
  "default",
  "disabled",
  "formnovalidate",
  "hidden",
  "indeterminate",
  "inert",
  "ismap",
  "loop",
  "multiple",
  "muted",
  "nomodule",
  "novalidate",
  "open",
  "playsinline",
  "readonly",
  "required",
  "reversed",
  "seamless",
  "selected",
  "adauctionheaders",
  "browsingtopics",
  "credentialless",
  "defaultchecked",
  "defaultmuted",
  "defaultselected",
  "defer",
  "disablepictureinpicture",
  "disableremoteplayback",
  "preservespitch",
  "shadowrootclonable",
  "shadowrootcustomelementregistry",
  "shadowrootdelegatesfocus",
  "shadowrootserializable",
  "sharedstoragewritable"
], vt = /* @__PURE__ */ new Set([
  "className",
  "value",
  "readOnly",
  "noValidate",
  "formNoValidate",
  "isMap",
  "noModule",
  "playsInline",
  "adAuctionHeaders",
  "allowFullscreen",
  "browsingTopics",
  "defaultChecked",
  "defaultMuted",
  "defaultSelected",
  "disablePictureInPicture",
  "disableRemotePlayback",
  "preservesPitch",
  "shadowRootClonable",
  "shadowRootCustomElementRegistry",
  "shadowRootDelegatesFocus",
  "shadowRootSerializable",
  "sharedStorageWritable",
  ...St
]), xt = /* @__PURE__ */ new Set(["innerHTML", "textContent", "innerText", "children"]), Ct = /* @__PURE__ */ Object.assign(/* @__PURE__ */ Object.create(null), {
  className: "class",
  htmlFor: "for"
}), _t = /* @__PURE__ */ Object.assign(/* @__PURE__ */ Object.create(null), {
  class: "className",
  novalidate: {
    $: "noValidate",
    FORM: 1
  },
  formnovalidate: {
    $: "formNoValidate",
    BUTTON: 1,
    INPUT: 1
  },
  ismap: {
    $: "isMap",
    IMG: 1
  },
  nomodule: {
    $: "noModule",
    SCRIPT: 1
  },
  playsinline: {
    $: "playsInline",
    VIDEO: 1
  },
  readonly: {
    $: "readOnly",
    INPUT: 1,
    TEXTAREA: 1
  },
  adauctionheaders: {
    $: "adAuctionHeaders",
    IFRAME: 1
  },
  allowfullscreen: {
    $: "allowFullscreen",
    IFRAME: 1
  },
  browsingtopics: {
    $: "browsingTopics",
    IMG: 1
  },
  defaultchecked: {
    $: "defaultChecked",
    INPUT: 1
  },
  defaultmuted: {
    $: "defaultMuted",
    AUDIO: 1,
    VIDEO: 1
  },
  defaultselected: {
    $: "defaultSelected",
    OPTION: 1
  },
  disablepictureinpicture: {
    $: "disablePictureInPicture",
    VIDEO: 1
  },
  disableremoteplayback: {
    $: "disableRemotePlayback",
    AUDIO: 1,
    VIDEO: 1
  },
  preservespitch: {
    $: "preservesPitch",
    AUDIO: 1,
    VIDEO: 1
  },
  shadowrootclonable: {
    $: "shadowRootClonable",
    TEMPLATE: 1
  },
  shadowrootdelegatesfocus: {
    $: "shadowRootDelegatesFocus",
    TEMPLATE: 1
  },
  shadowrootserializable: {
    $: "shadowRootSerializable",
    TEMPLATE: 1
  },
  sharedstoragewritable: {
    $: "sharedStorageWritable",
    IFRAME: 1,
    IMG: 1
  }
});
function At(e, t) {
  const n = _t[e];
  return typeof n == "object" ? n[t] ? n.$ : void 0 : n;
}
const Et = /* @__PURE__ */ new Set(["beforeinput", "click", "dblclick", "contextmenu", "focusin", "focusout", "input", "keydown", "keyup", "mousedown", "mousemove", "mouseout", "mouseover", "mouseup", "pointerdown", "pointermove", "pointerout", "pointerover", "pointerup", "touchend", "touchmove", "touchstart"]), Tt = /* @__PURE__ */ new Set([
  "altGlyph",
  "altGlyphDef",
  "altGlyphItem",
  "animate",
  "animateColor",
  "animateMotion",
  "animateTransform",
  "circle",
  "clipPath",
  "color-profile",
  "cursor",
  "defs",
  "desc",
  "ellipse",
  "feBlend",
  "feColorMatrix",
  "feComponentTransfer",
  "feComposite",
  "feConvolveMatrix",
  "feDiffuseLighting",
  "feDisplacementMap",
  "feDistantLight",
  "feDropShadow",
  "feFlood",
  "feFuncA",
  "feFuncB",
  "feFuncG",
  "feFuncR",
  "feGaussianBlur",
  "feImage",
  "feMerge",
  "feMergeNode",
  "feMorphology",
  "feOffset",
  "fePointLight",
  "feSpecularLighting",
  "feSpotLight",
  "feTile",
  "feTurbulence",
  "filter",
  "font",
  "font-face",
  "font-face-format",
  "font-face-name",
  "font-face-src",
  "font-face-uri",
  "foreignObject",
  "g",
  "glyph",
  "glyphRef",
  "hkern",
  "image",
  "line",
  "linearGradient",
  "marker",
  "mask",
  "metadata",
  "missing-glyph",
  "mpath",
  "path",
  "pattern",
  "polygon",
  "polyline",
  "radialGradient",
  "rect",
  "set",
  "stop",
  "svg",
  "switch",
  "symbol",
  "text",
  "textPath",
  "tref",
  "tspan",
  "use",
  "view",
  "vkern"
]), Pt = {
  xlink: "http://www.w3.org/1999/xlink",
  xml: "http://www.w3.org/XML/1998/namespace"
}, Ae = (e) => x(() => e());
function Nt(e, t, n) {
  let s = n.length, l = t.length, o = s, r = 0, i = 0, a = t[l - 1].nextSibling, c = null;
  for (; r < l || i < o; ) {
    if (t[r] === n[i]) {
      r++, i++;
      continue;
    }
    for (; t[l - 1] === n[o - 1]; )
      l--, o--;
    if (l === r) {
      const f = o < s ? i ? n[i - 1].nextSibling : n[o - i] : a;
      for (; i < o; ) e.insertBefore(n[i++], f);
    } else if (o === i)
      for (; r < l; )
        (!c || !c.has(t[r])) && t[r].remove(), r++;
    else if (t[r] === n[o - 1] && n[i] === t[l - 1]) {
      const f = t[--l].nextSibling;
      e.insertBefore(n[i++], t[r++].nextSibling), e.insertBefore(n[--o], f), t[l] = n[o];
    } else {
      if (!c) {
        c = /* @__PURE__ */ new Map();
        let u = i;
        for (; u < o; ) c.set(n[u], u++);
      }
      const f = c.get(t[r]);
      if (f != null)
        if (i < f && f < o) {
          let u = r, d = 1, m;
          for (; ++u < l && u < o && !((m = c.get(t[u])) == null || m !== f + d); )
            d++;
          if (d > f - i) {
            const y = t[r];
            for (; i < f; ) e.insertBefore(n[i++], y);
          } else e.replaceChild(n[i++], t[r++]);
        } else r++;
      else t[r++].remove();
    }
  }
}
const Ee = "_$DX_DELEGATE";
function Dt(e, t, n, s = {}) {
  let l;
  return F((o) => {
    l = o, t === document ? e() : g(t, e(), t.firstChild ? null : void 0, n);
  }, s.owner), () => {
    l(), t.textContent = "";
  };
}
function b(e, t, n, s) {
  let l;
  const o = () => {
    const i = document.createElement("template");
    return i.innerHTML = e, i.content.firstChild;
  }, r = () => (l || (l = o())).cloneNode(!0);
  return r.cloneNode = r, r;
}
function we(e, t = window.document) {
  const n = t[Ee] || (t[Ee] = /* @__PURE__ */ new Set());
  for (let s = 0, l = e.length; s < l; s++) {
    const o = e[s];
    n.has(o) || (n.add(o), t.addEventListener(o, Ft));
  }
}
function D(e, t, n) {
  n == null ? e.removeAttribute(t) : e.setAttribute(t, n);
}
function Mt(e, t, n, s) {
  s == null ? e.removeAttributeNS(t, n) : e.setAttributeNS(t, n, s);
}
function Ot(e, t, n) {
  n ? e.setAttribute(t, "") : e.removeAttribute(t);
}
function Lt(e, t) {
  t == null ? e.removeAttribute("class") : e.className = t;
}
function It(e, t, n, s) {
  if (s)
    Array.isArray(n) ? (e[`$$${t}`] = n[0], e[`$$${t}Data`] = n[1]) : e[`$$${t}`] = n;
  else if (Array.isArray(n)) {
    const l = n[0];
    e.addEventListener(t, n[0] = (o) => l.call(e, n[1], o));
  } else e.addEventListener(t, n, typeof n != "function" && n);
}
function Rt(e, t, n = {}) {
  const s = Object.keys(t || {}), l = Object.keys(n);
  let o, r;
  for (o = 0, r = l.length; o < r; o++) {
    const i = l[o];
    !i || i === "undefined" || t[i] || (Pe(e, i, !1), delete n[i]);
  }
  for (o = 0, r = s.length; o < r; o++) {
    const i = s[o], a = !!t[i];
    !i || i === "undefined" || n[i] === a || !a || (Pe(e, i, !0), n[i] = a);
  }
  return n;
}
function jt(e, t, n) {
  if (!t) return n ? D(e, "style") : t;
  const s = e.style;
  if (typeof t == "string") return s.cssText = t;
  typeof n == "string" && (s.cssText = n = void 0), n || (n = {}), t || (t = {});
  let l, o;
  for (o in n)
    t[o] == null && s.removeProperty(o), delete n[o];
  for (o in t)
    l = t[o], l !== n[o] && (s.setProperty(o, l), n[o] = l);
  return n;
}
function Te(e, t, n) {
  n != null ? e.style.setProperty(t, n) : e.style.removeProperty(t);
}
function Ue(e, t = {}, n, s) {
  const l = {};
  return s || v(() => l.children = H(e, t.children, l.children)), v(() => typeof t.ref == "function" && ke(t.ref, e)), v(() => Bt(e, t, n, !0, l, !0)), l;
}
function ke(e, t, n) {
  return P(() => e(t, n));
}
function g(e, t, n, s) {
  if (n !== void 0 && !s && (s = []), typeof t != "function") return H(e, t, s, n);
  v((l) => H(e, t(), l, n), s);
}
function Bt(e, t, n, s, l = {}, o = !1) {
  t || (t = {});
  for (const r in l)
    if (!(r in t)) {
      if (r === "children") continue;
      l[r] = Ne(e, r, null, l[r], n, o, t);
    }
  for (const r in t) {
    if (r === "children")
      continue;
    const i = t[r];
    l[r] = Ne(e, r, i, l[r], n, o, t);
  }
}
function zt(e) {
  return e.toLowerCase().replace(/-([a-z])/g, (t, n) => n.toUpperCase());
}
function Pe(e, t, n) {
  const s = t.trim().split(/\s+/);
  for (let l = 0, o = s.length; l < o; l++) e.classList.toggle(s[l], n);
}
function Ne(e, t, n, s, l, o, r) {
  let i, a, c, f, u;
  if (t === "style") return jt(e, n, s);
  if (t === "classList") return Rt(e, n, s);
  if (n === s) return s;
  if (t === "ref")
    o || n(e);
  else if (t.slice(0, 3) === "on:") {
    const d = t.slice(3);
    s && e.removeEventListener(d, s, typeof s != "function" && s), n && e.addEventListener(d, n, typeof n != "function" && n);
  } else if (t.slice(0, 10) === "oncapture:") {
    const d = t.slice(10);
    s && e.removeEventListener(d, s, !0), n && e.addEventListener(d, n, !0);
  } else if (t.slice(0, 2) === "on") {
    const d = t.slice(2).toLowerCase(), m = Et.has(d);
    if (!m && s) {
      const y = Array.isArray(s) ? s[0] : s;
      e.removeEventListener(d, y);
    }
    (m || n) && (It(e, d, n, m), m && we([d]));
  } else if (t.slice(0, 5) === "attr:")
    D(e, t.slice(5), n);
  else if (t.slice(0, 5) === "bool:")
    Ot(e, t.slice(5), n);
  else if ((u = t.slice(0, 5) === "prop:") || (c = xt.has(t)) || !l && ((f = At(t, e.tagName)) || (a = vt.has(t))) || (i = e.nodeName.includes("-") || "is" in r))
    u && (t = t.slice(5), a = !0), t === "class" || t === "className" ? Lt(e, n) : i && !a && !c ? e[zt(t)] = n : (t === "value" || t === "defaultValue") && (e.nodeName === "INPUT" || e.nodeName === "TEXTAREA") ? e[f || t] = n ?? "" : e[f || t] = n;
  else {
    const d = l && t.indexOf(":") > -1 && Pt[t.split(":")[0]];
    d ? Mt(e, d, t, n) : D(e, Ct[t] || t, n);
  }
  return n;
}
function Ft(e) {
  let t = e.target;
  const n = `$$${e.type}`, s = e.target, l = e.currentTarget, o = (a) => Object.defineProperty(e, "target", {
    configurable: !0,
    value: a
  }), r = () => {
    const a = t[n];
    if (a && !t.disabled) {
      const c = t[`${n}Data`];
      if (c !== void 0 ? a.call(t, c, e) : a.call(t, e), e.cancelBubble) return;
    }
    return t.host && typeof t.host != "string" && !t.host._$host && t.contains(e.target) && o(t.host), !0;
  }, i = () => {
    for (; r() && (t = t._$host || t.parentNode || t.host); ) ;
  };
  Object.defineProperty(e, "currentTarget", {
    configurable: !0,
    get() {
      return t || document;
    }
  });
  try {
    if (e.composedPath) {
      const a = e.composedPath();
      o(a[0]);
      for (let c = 0; c < a.length - 2 && (t = a[c], !!r()); c++) {
        if (t._$host) {
          t = t._$host, i();
          break;
        }
        if (t.parentNode === l)
          break;
      }
    } else i();
    o(s);
  } finally {
    e = t = null;
  }
}
function H(e, t, n, s, l) {
  for (; typeof n == "function"; ) n = n();
  if (t === n) return n;
  const o = typeof t, r = s !== void 0;
  if (e = r && n[0] && n[0].parentNode || e, o === "string" || o === "number") {
    if (o === "number" && (t = t.toString(), t === n))
      return n;
    if (r) {
      let i = n[0];
      i && i.nodeType === 3 ? i.data !== t && (i.data = t) : i = document.createTextNode(t), n = z(e, n, s, i);
    } else
      n !== "" && typeof n == "string" ? n = e.firstChild.data = t : n = e.textContent = t;
  } else if (t == null || o === "boolean")
    n = z(e, n, s);
  else {
    if (o === "function")
      return v(() => {
        let i = t();
        for (; typeof i == "function"; ) i = i();
        n = H(e, i, n, s);
      }), () => n;
    if (Array.isArray(t)) {
      const i = [], a = n && Array.isArray(n);
      if (de(i, t, n, l))
        return v(() => n = H(e, i, n, s, !0)), () => n;
      if (i.length === 0) {
        if (n = z(e, n, s), r) return n;
      } else a ? n.length === 0 ? De(e, i, s) : Nt(e, n, i) : (n && z(e), De(e, i));
      n = i;
    } else if (t.nodeType) {
      if (Array.isArray(n)) {
        if (r) return n = z(e, n, s, t);
        z(e, n, null, t);
      } else n == null || n === "" || !e.firstChild ? e.appendChild(t) : e.replaceChild(t, e.firstChild);
      n = t;
    }
  }
  return n;
}
function de(e, t, n, s) {
  let l = !1;
  for (let o = 0, r = t.length; o < r; o++) {
    let i = t[o], a = n && n[e.length], c;
    if (!(i == null || i === !0 || i === !1)) if ((c = typeof i) == "object" && i.nodeType)
      e.push(i);
    else if (Array.isArray(i))
      l = de(e, i, a) || l;
    else if (c === "function")
      if (s) {
        for (; typeof i == "function"; ) i = i();
        l = de(e, Array.isArray(i) ? i : [i], Array.isArray(a) ? a : [a]) || l;
      } else
        e.push(i), l = !0;
    else {
      const f = String(i);
      a && a.nodeType === 3 && a.data === f ? e.push(a) : e.push(document.createTextNode(f));
    }
  }
  return l;
}
function De(e, t, n = null) {
  for (let s = 0, l = t.length; s < l; s++) e.insertBefore(t[s], n);
}
function z(e, t, n, s) {
  if (n === void 0) return e.textContent = "";
  const l = s || document.createTextNode("");
  if (t.length) {
    let o = !1;
    for (let r = t.length - 1; r >= 0; r--) {
      const i = t[r];
      if (l !== i) {
        const a = i.parentNode === e;
        !o && !r ? a ? e.replaceChild(l, i) : e.insertBefore(l, n) : a && i.remove();
      } else o = !0;
    }
  } else e.insertBefore(l, n);
  return [l];
}
const Ut = "http://www.w3.org/2000/svg";
function Ve(e, t = !1, n = void 0) {
  return t ? document.createElementNS(Ut, e) : document.createElement(e, {
    is: n
  });
}
function Vt(e) {
  const {
    useShadow: t
  } = e, n = document.createTextNode(""), s = () => e.mount || document.body, l = at();
  let o;
  return Ie(() => {
    o || (o = ct(l, () => x(() => e.children)));
    const r = s();
    if (r instanceof HTMLHeadElement) {
      const [i, a] = N(!1), c = () => a(!0);
      F((f) => g(r, () => i() ? f() : o(), null)), J(c);
    } else {
      const i = Ve(e.isSVG ? "g" : "div", e.isSVG), a = t && i.attachShadow ? i.attachShadow({
        mode: "open"
      }) : i;
      Object.defineProperty(i, "_$host", {
        get() {
          return n.parentNode;
        },
        configurable: !0
      }), g(a, o), r.appendChild(i), e.ref && e.ref(i), J(() => r.contains(i) && r.removeChild(i));
    }
  }, void 0, {
    render: !0
  }), n;
}
function Wt(e, t) {
  const n = x(e);
  return x(() => {
    const s = n();
    switch (typeof s) {
      case "function":
        return P(() => s(t));
      case "string":
        const l = Tt.has(s), o = Ve(s, l, P(() => t.is));
        return Ue(o, t, l), o;
    }
  });
}
function Gt(e) {
  const [, t] = Fe(e, ["component"]);
  return Wt(() => e.component, t);
}
var Ht = ut({
  size: 24,
  color: "currentColor",
  strokeWidth: 2,
  absoluteStrokeWidth: !1,
  nonScalingStroke: !1,
  class: ""
}), Kt = /* @__PURE__ */ b("<svg>"), qt = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  "stroke-width": 2,
  "stroke-linecap": "round",
  "stroke-linejoin": "round"
}, B = qt, he = (...e) => e.filter((t, n, s) => !!t && t.trim() !== "" && s.indexOf(t) === n).join(" ").trim();
function ce(e) {
  return e != null;
}
function Xt(e, t = {}) {
  const n = t.attributeNames ?? {}, s = (d) => n[d] ?? d, l = e.size ?? e.width ?? B.width, o = e.size ?? e.height ?? B.height, r = e.aliases?.filter((d) => typeof d == "string" && d.trim() !== "").map((d) => `lucide-${d}`) ?? [], i = [...e.name ? [`lucide-${e.name}`] : [], ...r], a = t.className?.split(" ").filter(Boolean) ?? [], c = t.includeDefaultClasses === !1 ? he(...a) : he("lucide", ...i, ...a), f = t.absoluteStrokeWidth ? Number(t.strokeWidth ?? B["stroke-width"]) * Number(e.size ?? e.width ?? B.width) / Number(t.size ?? t.width ?? B.width) : t.strokeWidth ?? B["stroke-width"];
  return ["svg", {
    ...Object.entries(B).reduce((d, [m, y]) => (d[s(m)] = y, d), {}),
    ..."color" in t && t.color && {
      [s("stroke")]: t.color
    },
    ..."size" in t && ce(t.size) && {
      [s("width")]: t.size,
      [s("height")]: t.size
    },
    ..."width" in t && ce(t.width) && {
      [s("width")]: t.width
    },
    ..."height" in t && ce(t.height) && {
      [s("height")]: t.height
    },
    [s("stroke-width")]: f,
    ...c && {
      [s("class")]: c
    },
    [s("viewBox")]: `0 0 ${l} ${o}`,
    ...t.hasA11yProp === !1 ? {
      [s("aria-hidden")]: "true"
    } : {},
    ..."attributes" in t && t.attributes
  }, e.node.map((d) => {
    const [m, y, _] = d, M = t.nonScalingStroke ? {
      [s("vector-effect")]: "non-scaling-stroke",
      ...y
    } : y;
    return _ ? [m, M, _] : [m, M];
  })];
}
var Yt = Xt, Qt = (e) => {
  for (const t in e)
    if (t.startsWith("aria-") || t === "role" || t === "title")
      return !0;
  return !1;
}, Zt = (e) => {
  const [t, n] = Fe(e, ["color", "size", "width", "height", "strokeWidth", "children", "class", "icon", "iconNode", "absoluteStrokeWidth", "nonScalingStroke"]), s = ft(Ht), l = x(() => t.icon ?? {
    node: t.iconNode ?? [],
    size: 24,
    aliases: []
  }), o = x(() => Yt(l(), {
    color: t.color ?? s.color,
    width: t.width ?? t.size ?? s.size,
    height: t.height ?? t.size ?? s.size,
    strokeWidth: t.strokeWidth ?? s.strokeWidth,
    absoluteStrokeWidth: t.absoluteStrokeWidth ?? s.absoluteStrokeWidth,
    nonScalingStroke: t.nonScalingStroke ?? s.nonScalingStroke,
    className: he("lucide-icon", s.class, t.class),
    hasA11yProp: !!t.children || Qt(n),
    attributes: n
  }));
  return (() => {
    var r = Kt();
    return Ue(r, U(() => o()[1]), !0, !0), g(r, h(ie, {
      get each() {
        return o()[2] ?? [];
      },
      children: ([i, a]) => h(Gt, U({
        component: i
      }, a))
    })), r;
  })();
}, le = Zt, We = {
  name: "x",
  size: 24,
  node: [["path", {
    d: "M18 6 6 18",
    key: "1bl5f8"
  }], ["path", {
    d: "m6 6 12 12",
    key: "d8bk6v"
  }]]
};
We.node;
var Jt = (e) => h(le, U(e, {
  icon: We
})), en = Jt, Ge = {
  name: "check-check",
  size: 24,
  node: [["path", {
    d: "M18 6 7 17l-5-5",
    key: "116fxf"
  }], ["path", {
    d: "m22 10-7.5 7.5L13 16",
    key: "ke71qq"
  }]]
};
Ge.node;
var tn = (e) => h(le, U(e, {
  icon: Ge
})), nn = tn, He = {
  name: "external-link",
  size: 24,
  node: [["path", {
    d: "M15 3h6v6",
    key: "1q9fwt"
  }], ["path", {
    d: "M10 14 21 3",
    key: "gplh6r"
  }], ["path", {
    d: "M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6",
    key: "a6xqqp"
  }]]
};
He.node;
var sn = (e) => h(le, U(e, {
  icon: He
})), ln = sn, Ke = {
  name: "chevron-right",
  size: 24,
  node: [["path", {
    d: "m9 18 6-6-6-6",
    key: "mthhwq"
  }]]
};
Ke.node;
var rn = (e) => h(le, U(e, {
  icon: Ke
})), qe = rn, on = /* @__PURE__ */ b("<div class=sp-menu-backdrop><div class=sp-menu role=menu>"), an = /* @__PURE__ */ b("<div class=sp-menu-sep role=separator>"), cn = /* @__PURE__ */ b("<button type=button class=sp-menu-item role=menuitem>");
function un(e) {
  if (e instanceof MouseEvent && (e.clientX || e.clientY)) return {
    x: e.clientX,
    y: e.clientY
  };
  const t = e.currentTarget.getBoundingClientRect();
  return {
    x: t.left + 12,
    y: t.top + Math.min(t.height, 24)
  };
}
const Xe = (e) => e.key === "ContextMenu" || e.key === "F10" && e.shiftKey, X = 8;
function fn(e) {
  let t;
  const [n, s] = N({
    x: e.menu.x,
    y: e.menu.y
  }), l = document.activeElement, o = () => [...t?.querySelectorAll(".sp-menu-item") ?? []];
  ot(() => {
    if (!t) return;
    const {
      width: a,
      height: c
    } = t.getBoundingClientRect();
    s({
      x: Math.max(X, Math.min(e.menu.x, window.innerWidth - a - X)),
      y: Math.max(X, Math.min(e.menu.y, window.innerHeight - c - X))
    }), o()[0]?.focus();
  }), J(() => l?.focus?.());
  function r(a) {
    e.onClose(), a.run();
  }
  function i(a) {
    a.stopPropagation();
    const c = o(), f = c.indexOf(document.activeElement);
    if (a.key === "Escape")
      a.preventDefault(), e.onClose();
    else if (a.key === "ArrowDown" || a.key === "ArrowUp") {
      a.preventDefault();
      const u = a.key === "ArrowDown" ? 1 : -1;
      c[(f + u + c.length) % c.length]?.focus();
    } else a.key === "Home" || a.key === "End" ? (a.preventDefault(), (a.key === "Home" ? c[0] : c[c.length - 1])?.focus()) : a.key === "Tab" && (a.preventDefault(), e.onClose());
  }
  return h(Vt, {
    get children() {
      var a = on(), c = a.firstChild;
      a.$$contextmenu = (u) => {
        u.preventDefault(), e.onClose();
      }, a.$$mousedown = (u) => {
        u.target === u.currentTarget && e.onClose();
      }, c.$$contextmenu = (u) => u.preventDefault(), c.$$keydown = i;
      var f = t;
      return typeof f == "function" ? ke(f, c) : t = c, g(c, h(ie, {
        get each() {
          return e.menu.items;
        },
        children: (u) => h($, {
          when: u !== "separator" && u,
          get fallback() {
            return an();
          },
          children: (d) => (() => {
            var m = cn();
            return m.$$click = () => r(d()), g(m, () => d().label), m;
          })()
        })
      })), v((u) => {
        var d = `${n().x}px`, m = `${n().y}px`;
        return d !== u.e && Te(c, "left", u.e = d), m !== u.t && Te(c, "top", u.t = m), u;
      }, {
        e: void 0,
        t: void 0
      }), a;
    }
  });
}
we(["mousedown", "contextmenu", "keydown", "click"]);
const dn = /^[A-Za-z0-9 _.,:;/()\[\]=?#&%@+-]*$/;
function hn(e) {
  return dn.test(e);
}
function Ye(e) {
  const t = e.replace(/\s+/g, " ").trim();
  return t && hn(t) ? `claude "${t}"` : null;
}
function gn(e, t) {
  return Ye(t) === null ? !1 : typeof e.askClaude == "function" || typeof e.openTerminal == "function";
}
async function mn(e, t) {
  if (typeof e.askClaude == "function")
    return e.askClaude({ prompt: t.prompt, context: t.context, cwd: t.cwd });
  const n = Ye(t.prompt);
  return !n || typeof e.openTerminal != "function" ? !1 : (e.openTerminal({ command: n, cwd: t.cwd, run: !0 }), !0);
}
const Qe = {
  dm: "DM",
  "group-dm": "group DM",
  mention: "mention",
  group: "group mention",
  thread: "thread reply",
  broadcast: "broadcast"
}, pn = (e) => e.threadTs ? `${e.channel}:${e.threadTs}` : e.channel;
function wn(e, t) {
  const n = `${e.replace(/\/*$/, "/")}archives/${t.channel}/p${t.ts.replace(".", "")}`;
  return t.threadTs ? `${n}?thread_ts=${t.threadTs}&cid=${t.channel}` : n;
}
var kn = /* @__PURE__ */ b("<li class=sk-problem tabindex=0><span class=sk-problem-text><span class=sk-who></span> </span><span class=sk-since>"), bn = /* @__PURE__ */ b("<span class=sk-count>"), yn = /* @__PURE__ */ b("<ul class=sk-checks>"), $n = /* @__PURE__ */ b("<div class=sk-incident><button class=sk-incident-head><span class=sk-dot></span><span class=sk-incident-title></span><span class=sk-since>"), Sn = /* @__PURE__ */ b("<div class=sk-preview><span class=sk-who></span> "), vn = /* @__PURE__ */ b("<label class=sk-check><input type=checkbox name=clearTokens> Remove the saved tokens"), xn = /* @__PURE__ */ b("<button class=sk-btn type=button>Cancel"), Cn = /* @__PURE__ */ b(`<form class=sk-settings><label class=sk-field><span>User OAuth token</span><input class=sk-input name=userToken type=password autocomplete=off></label><label class=sk-field><span>App-level token</span><input class=sk-input name=appToken type=password autocomplete=off><small>Both come from a Slack app of your own. <a href=https://github.com/froquede/specterm-plugins/tree/main/slack#setting-it-up>How to make it</a></small></label><label class=sk-check><input type=checkbox name=alertThreads> Replies in threads I'm in</label><label class=sk-check><input type=checkbox name=alertBroadcasts> @here, @channel and @everyone</label><label class=sk-check><input type=checkbox name=toastText> Show the message in toasts</label><label class=sk-field><span>Never alert in</span><textarea class=sk-input name=mute rows=3 placeholder="channel names, one per line
alerts-*"></textarea><small>* matches anything. DMs are never muted.</small></label><div class=sk-row><button class="sk-btn sk-btn-primary"type=submit>`), _n = /* @__PURE__ */ b('<button class=sk-icon-btn title="Dismiss all">'), An = /* @__PURE__ */ b('<button class=sk-icon-btn title="Open Slack">'), En = /* @__PURE__ */ b("<div class=sk-error>"), Tn = /* @__PURE__ */ b("<button class=sk-btn>Retry"), Pn = /* @__PURE__ */ b("<div class=sk-status><span class=sk-dot></span><span>"), Nn = /* @__PURE__ */ b("<div class=sk-incidents>"), Dn = /* @__PURE__ */ b("<button class=sk-section-toggle>Settings"), Mn = /* @__PURE__ */ b("<div class=sk-empty>Get told here when someone mentions you, DMs you or replies in your threads."), On = /* @__PURE__ */ b("<div class=sk-panel><div class=sk-header><span class=sk-title>Slack</span><button class=sk-icon-btn title=Close></button></div><div class=sk-scroll>"), Ln = /* @__PURE__ */ b("<div class=sk-empty>Nothing unseen.");
const In = "https://github.com/froquede/specterm-plugins/tree/main/slack#setting-it-up", w = F(() => {
  const [e, t] = N(null), [n, s] = N(null), [l, o] = N(/* @__PURE__ */ new Set()), [r, i] = N(!1), [a, c] = N(null), [f, u] = N(null);
  return {
    snap: e,
    setSnap: t,
    config: n,
    setConfig: s,
    open: l,
    setOpen: o,
    showSettings: r,
    setShowSettings: i,
    error: a,
    setError: c,
    menu: f,
    setMenu: u
  };
});
let Ze = null;
const Je = (e, t) => w.setOpen((n) => {
  const s = new Set(n);
  return t ?? !s.has(e) ? s.add(e) : s.delete(e), s;
});
function et(e) {
  const t = Math.max(0, Math.round((Date.now() - Date.parse(e)) / 1e3));
  return t < 60 ? "now" : t < 3600 ? `${Math.round(t / 60)} min` : t < 86400 ? `${Math.round(t / 3600)} h` : `${Math.round(t / 86400)} d`;
}
function Rn(e) {
  return e.kind === "dm" ? e.channelName || e.userName : e.threadTs ? `Thread in ${e.channelName}` : e.channelName;
}
const R = () => w.snap()?.me?.teamUrl ?? "", V = (e) => wn(R(), e);
function jn(e) {
  const t = e.slice(-5).map(V).join(" "), n = e.length === 1;
  return `Read ${n ? "this Slack message" : "these Slack messages"} and the thread around ${n ? "it" : "them"} with your Slack tools: ${t}. Tell me who wants what from me and what I need to know to answer, then wait. Do not post, react or mark anything in Slack.`;
}
function Bn(e, t) {
  const n = e.slice(-5).map(V).join(`
`);
  return `Slack messages, as shown in Specterm:

${t}

Links:
${n}
`;
}
function ne(e, t, n, s) {
  t.preventDefault(), t.stopPropagation();
  const l = [], o = n[n.length - 1], r = R() ? jn(n) : "";
  if (r && gn(e, r)) {
    const a = Bn(n, s);
    l.push({
      label: "Ask Claude about it",
      run: () => void mn(e, {
        prompt: r,
        context: a,
        cwd: Ze ?? void 0
      })
    });
  }
  R() && l.push({
    label: "Open in Slack",
    run: () => e.openExternal(V(o))
  }), l.push({
    label: n.length === 1 ? "Dismiss" : `Dismiss ${n.length}`,
    run: () => tt(e, n.map((a) => a.id))
  }), l.push("separator");
  const i = (a) => void (e.copyText ? e.copyText(a) : navigator.clipboard.writeText(a)).catch(() => {
  });
  l.push({
    label: "Copy text",
    run: () => i(s)
  }), R() && l.push({
    label: "Copy link",
    run: () => i(V(o))
  }), w.setMenu({
    ...un(t),
    items: l
  });
}
function tt(e, t) {
  e.invoke("dismiss", t).then((n) => w.setSnap(n), (n) => w.setError(String(n)));
}
const ge = (e) => `${e.userName}: ${e.text}`;
function zn(e) {
  const t = () => e.alert;
  return (() => {
    var n = kn(), s = n.firstChild, l = s.firstChild;
    l.nextSibling;
    var o = s.nextSibling;
    return n.$$dblclick = () => R() && e.api.openExternal(V(t())), n.$$keydown = (r) => Xe(r) && ne(e.api, r, [t()], ge(t())), n.$$contextmenu = (r) => ne(e.api, r, [t()], ge(t())), g(l, () => t().userName), g(s, () => t().text, null), g(o, () => et(t().at)), v(() => D(n, "title", `${Qe[t().kind]} · ${new Date(t().at).toLocaleString()}`)), n;
  })();
}
function Fn(e) {
  const t = () => e.group, n = () => w.open().has(t().key), s = () => [t().title, ...t().alerts.map(ge)].join(`
`);
  return (() => {
    var l = $n(), o = l.firstChild, r = o.firstChild, i = r.nextSibling, a = i.nextSibling;
    return o.$$keydown = (c) => Xe(c) && ne(e.api, c, t().alerts, s()), o.$$contextmenu = (c) => ne(e.api, c, t().alerts, s()), o.$$dblclick = () => R() && e.api.openExternal(V(t().latest)), o.$$click = () => Je(t().key), g(o, h(qe, {
      size: 12
    }), r), g(i, () => t().title), g(o, h($, {
      get when() {
        return t().alerts.length > 1;
      },
      get children() {
        var c = bn();
        return g(c, () => t().alerts.length), c;
      }
    }), a), g(a, () => et(t().latest.at)), g(l, h($, {
      get when() {
        return n();
      },
      get fallback() {
        return (() => {
          var c = Sn(), f = c.firstChild;
          return f.nextSibling, g(f, () => t().latest.userName), g(c, () => t().latest.text, null), c;
        })();
      },
      get children() {
        var c = yn();
        return g(c, h(ie, {
          get each() {
            return t().alerts;
          },
          children: (f) => h(zn, {
            get api() {
              return e.api;
            },
            alert: f
          })
        })), c;
      }
    }), null), v((c) => {
      var f = t().key, u = !!n(), d = Qe[t().latest.kind], m = t().latest.kind;
      return f !== c.e && D(l, "data-group", c.e = f), u !== c.t && o.classList.toggle("expanded", c.t = u), d !== c.a && D(o, "title", c.a = d), m !== c.o && D(r, "data-kind", c.o = m), c;
    }, {
      e: void 0,
      t: void 0,
      a: void 0,
      o: void 0
    }), l;
  })();
}
function Un(e) {
  const t = () => w.config();
  let n;
  const [s, l] = N(!1), o = (r) => {
    r.preventDefault();
    const i = new FormData(n), a = {
      alertThreads: i.get("alertThreads") === "on",
      alertBroadcasts: i.get("alertBroadcasts") === "on",
      toastText: i.get("toastText") === "on",
      mute: String(i.get("mute") ?? "")
    };
    for (const c of ["userToken", "appToken"]) {
      const f = String(i.get(c) ?? "").trim();
      f !== "" && (a[c] = f);
    }
    i.get("clearTokens") === "on" && (a.userToken = a.appToken = ""), l(!0), e.api.invoke("configure", a).then((c) => {
      w.setConfig(c), w.setError(null), w.setShowSettings(!1), n.reset();
    }, (c) => w.setError(c instanceof Error ? c.message.replace(/^Error invoking remote method '[^']*': (Error: )?/, "") : String(c))).finally(() => l(!1));
  };
  return h($, {
    get when() {
      return t();
    },
    keyed: !0,
    children: (r) => (() => {
      var i = Cn(), a = i.firstChild, c = a.firstChild, f = c.nextSibling, u = a.nextSibling, d = u.firstChild, m = d.nextSibling, y = m.nextSibling, _ = y.firstChild, M = _.nextSibling, I = u.nextSibling, A = I.firstChild, C = I.nextSibling, T = C.firstChild, O = C.nextSibling, re = O.firstChild, be = O.nextSibling, nt = be.firstChild, st = nt.nextSibling, ye = be.nextSibling, $e = ye.firstChild;
      i.addEventListener("submit", o);
      var Se = n;
      return typeof Se == "function" ? ke(Se, i) : n = i, M.$$click = (E) => (E.preventDefault(), e.api.openExternal(In)), g(i, h($, {
        get when() {
          return r.hasUserToken || r.hasAppToken;
        },
        get children() {
          return vn();
        }
      }), I), g(st, () => r.mute.join(`
`)), g($e, () => s() ? "Saving…" : "Save"), g(ye, h($, {
        get when() {
          return w.snap()?.configured;
        },
        get children() {
          var E = xn();
          return E.$$click = () => w.setShowSettings(!1), E;
        }
      }), null), v((E) => {
        var ve = r.hasUserToken ? "saved (type to replace)" : "xoxp-…", xe = r.hasAppToken ? "saved (type to replace)" : "xapp-…", Ce = s();
        return ve !== E.e && D(f, "placeholder", E.e = ve), xe !== E.t && D(m, "placeholder", E.t = xe), Ce !== E.a && ($e.disabled = E.a = Ce), E;
      }, {
        e: void 0,
        t: void 0,
        a: void 0
      }), v(() => A.checked = r.alertThreads), v(() => T.checked = r.alertBroadcasts), v(() => re.checked = r.toastText), i;
    })()
  });
}
function Vn(e) {
  switch (e.status.state) {
    case "connected":
      return e.me ? `Listening as ${e.me.name}` : "Listening";
    case "connecting":
      return "Connecting…";
    case "error":
      return e.status.message;
    default:
      return "Off";
  }
}
function Wn(e) {
  const t = () => w.snap(), n = x(() => {
    const s = /* @__PURE__ */ new Map();
    for (const l of t()?.alerts ?? []) {
      const o = pn(l), r = s.get(o);
      r ? r.push(l) : s.set(o, [l]);
    }
    return [...s.entries()].map(([l, o]) => {
      const r = o[o.length - 1];
      return {
        key: l,
        alerts: o,
        latest: r,
        title: Rn(r)
      };
    }).sort((l, o) => o.latest.at.localeCompare(l.latest.at));
  });
  return (() => {
    var s = On(), l = s.firstChild, o = l.firstChild, r = o.nextSibling, i = l.nextSibling;
    return g(l, h($, {
      get when() {
        return t()?.configured;
      },
      get children() {
        return [h($, {
          get when() {
            return (t()?.alerts.length ?? 0) > 0;
          },
          get children() {
            var a = _n();
            return a.$$click = () => tt(e.api, "all"), g(a, h(nn, {
              size: 14
            })), a;
          }
        }), h($, {
          get when() {
            return R();
          },
          get children() {
            var a = An();
            return a.$$click = () => e.api.openExternal(R()), g(a, h(ln, {
              size: 14
            })), a;
          }
        })];
      }
    }), r), r.$$click = () => e.api.close(), g(r, h(en, {
      size: 14
    })), g(i, h($, {
      get when() {
        return w.error();
      },
      get children() {
        var a = En();
        return g(a, () => w.error()), a;
      }
    }), null), g(i, h($, {
      get when() {
        return Ae(() => !!t()?.configured)() && !w.showSettings();
      },
      get children() {
        return [(() => {
          var a = Pn(), c = a.firstChild, f = c.nextSibling;
          return g(f, () => Vn(t())), g(a, h($, {
            get when() {
              return t().status.state === "error";
            },
            get children() {
              var u = Tn();
              return u.$$click = () => e.api.invoke("reconnect"), u;
            }
          }), null), v(() => D(c, "data-state", t().status.state)), a;
        })(), h($, {
          get when() {
            return n().length > 0;
          },
          get fallback() {
            return Ln();
          },
          get children() {
            var a = Nn();
            return g(a, h(ie, {
              get each() {
                return n();
              },
              children: (c) => h(Fn, {
                get api() {
                  return e.api;
                },
                group: c
              })
            })), a;
          }
        }), (() => {
          var a = Dn(), c = a.firstChild;
          return a.$$click = () => w.setShowSettings(!0), g(a, h(qe, {
            size: 12
          }), c), a;
        })()];
      }
    }), null), g(i, h($, {
      get when() {
        return Ae(() => !!t())() && (!t().configured || w.showSettings());
      },
      get children() {
        return [h($, {
          get when() {
            return !t().configured;
          },
          get children() {
            return Mn();
          }
        }), h(Un, {
          get api() {
            return e.api;
          }
        })];
      }
    }), null), g(s, h($, {
      get when() {
        return w.menu();
      },
      children: (a) => h(fn, {
        get menu() {
          return a();
        },
        onClose: () => w.setMenu(null)
      })
    }), null), s;
  })();
}
function Gn(e, t) {
  const n = t.on("changed", (r) => w.setSnap(r)), s = t.onActiveCwd((r) => Ze = r), l = t.onReveal((r) => {
    const i = r?.group;
    typeof i == "string" && (w.setShowSettings(!1), Je(i, !0), queueMicrotask(() => e.querySelector(`[data-group="${CSS.escape(i)}"]`)?.scrollIntoView({
      block: "nearest"
    })));
  });
  t.invoke("snapshot").then((r) => w.setSnap(r), (r) => w.setError(String(r))), t.invoke("config").then((r) => w.setConfig(r), (r) => w.setError(String(r)));
  const o = Dt(() => h(Wn, {
    api: t
  }), e);
  return () => {
    o(), n(), s(), l(), w.setMenu(null);
  };
}
we(["contextmenu", "keydown", "dblclick", "click"]);
export {
  Gn as mount
};
