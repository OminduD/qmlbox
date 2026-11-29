import QtQuick
import QtQuick.Controls
import QtQuick.Layouts

Item {
    id: panel
    property bool active: false
    property bool externalLanguageSwitchEnabled: false
    property bool desktopPanel: false
    property bool languagePopupListEnabled: false
    signal externalLanguageSwitch(var localeList, int currentIndex)
    signal externalLanguageSwitchRequested(var localeList, int currentIndex)

    implicitWidth: 640
    implicitHeight: 210
    visible: active

    readonly property var rows: [
        ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "⌫"],
        ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
        ["a", "s", "d", "f", "g", "h", "j", "k", "l", "↵"],
        ["⇧", "z", "x", "c", "v", "b", "n", "m", "Space"]
    ]
    property bool shifted: false

    function dispatchKey(label) {
        if (label === "⇧") {
            shifted = !shifted
            return
        }
        if (label === "⌫") {
            const target = panel.Window.activeFocusItem
            if (target && typeof target.text === "string" && typeof target.cursorPosition === "number") {
                const pos = target.cursorPosition
                if (pos > 0) {
                    target.text = target.text.slice(0, pos - 1) + target.text.slice(pos)
                    target.cursorPosition = pos - 1
                }
            }
            return
        }
        if (label === "↵") {
            const target = panel.Window.activeFocusItem
            if (target && typeof target.accepted === "function")
                target.accepted()
            return
        }
        const ch = label === "Space" ? " " : (shifted ? label.toUpperCase() : label)
        const target = panel.Window.activeFocusItem
        if (target && typeof target.text === "string" && typeof target.cursorPosition === "number") {
            const pos = target.cursorPosition
            target.text = target.text.slice(0, pos) + ch + target.text.slice(pos)
            target.cursorPosition = pos + ch.length
        }
    }

    Rectangle {
        anchors.fill: parent
        radius: 10
        color: "#e6181d25"
        border.color: "#384454"
        border.width: 1

        ColumnLayout {
            anchors.fill: parent
            anchors.margins: 10
            spacing: 6

            Repeater {
                model: panel.rows
                RowLayout {
                    Layout.fillWidth: true
                    Layout.fillHeight: true
                    spacing: 6

                    Repeater {
                        model: modelData
                        Button {
                            Layout.fillWidth: true
                            Layout.fillHeight: true
                            Layout.preferredWidth: modelData === "Space" ? 160 : 40
                            text: (modelData.length === 1 && panel.shifted) ? modelData.toUpperCase() : modelData
                            focusPolicy: Qt.NoFocus
                            onClicked: panel.dispatchKey(modelData)
                        }
                    }
                }
            }
        }
    }
}
