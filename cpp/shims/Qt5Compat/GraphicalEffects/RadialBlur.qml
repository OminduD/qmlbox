import QtQuick
import QtQuick.Effects

MultiEffect {
    property real angle: 0
    property real horizontalOffset: 0
    property real verticalOffset: 0
    property int samples: 9
    property bool transparentBorder: false
    property bool cached: false

    blurEnabled: Math.abs(angle) > 0
    blurMax: 64
    blur: Math.min(1.0, Math.max(0.0, Math.abs(angle) / 45.0))
    autoPaddingEnabled: transparentBorder
}
