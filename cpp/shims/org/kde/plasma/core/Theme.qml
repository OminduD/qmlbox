pragma Singleton
import QtQuick

QtObject {
    readonly property SystemPalette palette: SystemPalette {}
    readonly property color textColor: palette.windowText
    readonly property color backgroundColor: palette.window
    readonly property color highlightColor: palette.highlight
    readonly property color highlightedTextColor: palette.highlightedText
    readonly property color linkColor: palette.highlight
    readonly property color positiveTextColor: "#237a38"
    readonly property color neutralTextColor: "#9c6100"
    readonly property color negativeTextColor: "#bd3030"
    readonly property font defaultFont: Qt.font({ family: "sans-serif" })
    readonly property font smallFont: Qt.font({ pixelSize: 11 })
}
