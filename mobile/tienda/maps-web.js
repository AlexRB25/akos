// Solo para las capturas de tienda (export web): react-native-maps no corre en web. Pinta un mapa con mosaicos de
// OpenStreetMap y los marcadores en su lugar. La app real (Android/iOS) usa react-native-maps normal.
const React = require("react");
const { View, Text, Pressable } = require("react-native");

const ZOOM = 14, TILE = 256;
const px = (lat, lng) => {
  const s = Math.sin((lat * Math.PI) / 180), n = 2 ** ZOOM * TILE;
  return { x: ((lng + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
};

function MapView({ style, region, initialRegion, children }) {
  const [size, setSize] = React.useState({ width: 400, height: 600 });
  const r = region || initialRegion || { latitude: 20.6736, longitude: -103.344 };
  const c = px(r.latitude, r.longitude);
  const x0 = c.x - size.width / 2, y0 = c.y - size.height / 2;
  const tiles = [];
  for (let tx = Math.floor(x0 / TILE); tx <= Math.floor((x0 + size.width) / TILE); tx++)
    for (let ty = Math.floor(y0 / TILE); ty <= Math.floor((y0 + size.height) / TILE); ty++)
      tiles.push(React.createElement("img", { key: tx + "-" + ty, src: `https://tile.openstreetmap.org/${ZOOM}/${tx}/${ty}.png`, style: { position: "absolute", left: tx * TILE - x0, top: ty * TILE - y0, width: TILE, height: TILE } }));
  const marks = [];
  React.Children.forEach(children, (ch) => {
    if (!ch || !ch.props || !ch.props.coordinate) return;
    const p = px(ch.props.coordinate.latitude, ch.props.coordinate.longitude);
    marks.push(React.createElement(View, { key: marks.length, style: { position: "absolute", left: p.x - x0, top: p.y - y0, transform: [{ translateX: "-50%" }, { translateY: "-100%" }] } }, ch.props.children || React.createElement(View, { style: { width: 22, height: 22, borderRadius: 11, backgroundColor: "#D0131A", borderWidth: 3, borderColor: "#fff" } })));
  });
  return React.createElement(View, { style: [{ overflow: "hidden", backgroundColor: "#e8e4da" }, style], onLayout: (e) => setSize(e.nativeEvent.layout) },
    tiles, marks,
    React.createElement(View, { style: { position: "absolute", left: size.width / 2 - 9, top: size.height / 2 - 9, width: 18, height: 18, borderRadius: 9, backgroundColor: "#1C64F2", borderWidth: 3, borderColor: "#fff" } }),
    React.createElement(Text, { style: { position: "absolute", right: 4, bottom: 2, fontSize: 9, color: "#555" } }, "© OpenStreetMap"));
}
const Nothing = () => null;
module.exports = MapView;
module.exports.default = MapView;
module.exports.Marker = Nothing;
module.exports.Circle = Nothing;
module.exports.Callout = Nothing;
module.exports.PROVIDER_GOOGLE = "google";
