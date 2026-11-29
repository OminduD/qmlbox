import QtQuick

QtObject {
    id: style

    property string fontFamily: "sans-serif"
    property real keyboardDesignWidth: 2560
    property real keyboardDesignHeight: 800
    property real keyboardRelativeLeftMargin: 0.0
    property real keyboardRelativeRightMargin: 0.0
    property real keyboardRelativeTopMargin: 0.0
    property real keyboardRelativeBottomMargin: 0.0
    property real keyIconScale: 1.0
    property real selectionListHeight: 40

    property Component keyboardBackground: null
    property Component keyPanel: null
    property Component uppercaseKeyPanel: null
    property Component numberKeyPanel: null
    property Component flickKeyPanel: null
    property Component backspaceKeyPanel: null
    property Component enterKeyPanel: null
    property Component hideKeyPanel: null
    property Component shiftKeyPanel: null
    property Component spaceKeyPanel: null
    property Component symbolKeyPanel: null
    property Component languageKeyPanel: null
    property Component modeKeyPanel: null
    property Component navigationKeyPanel: null
    property Component handwritingKeyPanel: null
    property Component selectionListBackground: null
    property Component selectionListItem: null
    property Component selectionListSeparator: null
    property real characterPreviewMargin: 0
    property Component characterPreviewDelegate: null
    property Component alternateKeysListItem: null
    property Component alternateKeysListHighlight: null
    property Component alternateKeysListBackground: null
    property Component traceInputKeyPanel: null
    property Component traceCanvasDelegate: null
}
