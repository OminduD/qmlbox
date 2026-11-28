import QtQuick
import QtQuick.Effects

MultiEffect {
    property real desaturation: 0.0
    property bool cached: false

    saturation: -Math.max(0.0, Math.min(1.0, desaturation))
}
