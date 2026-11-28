import QtQuick
import QtQuick.Effects

MultiEffect {
    property color color: "#80000000"
    property real horizontalOffset: 0
    property real verticalOffset: 0
    property real radius: 0
    property int samples: 9
    property real spread: 0
    property bool fast: false
    property bool transparentBorder: true
    property bool cached: false

    shadowEnabled: true
    shadowColor: color
    shadowHorizontalOffset: horizontalOffset
    shadowVerticalOffset: verticalOffset
    shadowBlur: Math.min(1.0, Math.max(0.0, radius / 32.0))
    shadowScale: 1.0 + Math.max(0.0, spread) * 0.2
    autoPaddingEnabled: transparentBorder
}
