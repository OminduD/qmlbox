import QtQuick
import QtQuick.Effects

MultiEffect {
    property real hue: 0.0
    property real saturation: 0.5
    property real lightness: 0.0
    property bool cached: false

    colorization: 1.0
    colorizationColor: Qt.hsla(hue, saturation, Math.max(0.0, Math.min(1.0, 0.5 + lightness * 0.5)), 1.0)
}
