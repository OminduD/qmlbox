import QtQuick
import QtQuick.Effects

MultiEffect {
    property var maskSource: null
    property real radius: 0
    property int samples: 9
    property bool fast: false
    property bool transparentBorder: false
    property bool cached: false

    blurEnabled: radius > 0
    blurMax: 64
    blur: Math.min(1.0, Math.max(0.0, radius / 64.0))
    autoPaddingEnabled: transparentBorder
}
