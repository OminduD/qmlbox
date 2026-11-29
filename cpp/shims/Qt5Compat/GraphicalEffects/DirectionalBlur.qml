import QtQuick
import QtQuick.Effects

MultiEffect {
    property real angle: 0
    property real length: 0
    property int samples: 9
    property bool transparentBorder: false
    property bool cached: false

    blurEnabled: length > 0
    blurMax: 64
    blur: Math.min(1.0, Math.max(0.0, length / 64.0))
    autoPaddingEnabled: transparentBorder
}
