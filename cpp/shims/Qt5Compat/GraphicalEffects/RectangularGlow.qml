import QtQuick

Rectangle {
    property real glowRadius: 0
    property real spread: 0
    property real cornerRadius: 0
    property bool cached: false

    radius: cornerRadius + glowRadius * 0.5
    opacity: 0.45
}
