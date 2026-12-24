  const drink = {
    coffee: '#2b0f04', mid: '#a8521c', milk: '#f0d3a6', foam: '#fbeacb',
    milkRatio: 0.55, fill: 0.86, foamAmt: 0.6, ice: 4, straw: 1
  };
const Cup = window.Cup = {
    mode: 'hero',          // hero | ritual | lab | visit | off
    ritual: 0,             // 0..1 scroll progress through the pour
    drink: { ...drink },
    name: 'SLOSH',
    ready: false,
    shake(v) { this._impulse = (this._impulse || 0) + v; },
    splash() { this._splash = true; },
    setName(n) { this.name = n || 'SLOSH'; this._label && this._label(); }
  };

