import QtQuick
import QtQuick.Effects

MultiEffect {
    property real threshold: 0.5
    property real spread: 0.0
    property bool cached: false

    maskEnabled: true
    maskThresholdMin: Math.max(0.0, threshold - spread)
    maskSpreadAtMin: Math.max(0.0, spread)
}
