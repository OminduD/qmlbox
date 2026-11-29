import QtQuick
import QtQuick.Effects

MultiEffect {
    property real gamma: 1.0
    property bool cached: false
    brightness: Math.max(-1.0, Math.min(1.0, (gamma - 1.0) * 0.35))
}
