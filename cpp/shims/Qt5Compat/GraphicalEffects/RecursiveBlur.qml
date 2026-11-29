import QtQuick
import QtQuick.Effects

MultiEffect {
    property int loops: 1
    property real radius: 0
    property bool transparentBorder: false
    property bool cached: false

    blurEnabled: radius > 0
    blurMax: 64
    blur: Math.min(1.0, Math.max(0.0, radius / 64.0))
    autoPaddingEnabled: transparentBorder
}
