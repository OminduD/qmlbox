import QtQuick
import QtQuick.Effects

MultiEffect {
    property bool invert: false
    property bool cached: false

    maskEnabled: true
    maskInverted: invert
}
