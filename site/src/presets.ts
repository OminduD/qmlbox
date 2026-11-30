export interface QmlPreset {
  id: string;
  label: string;
  version: string;
  description: string;
  source: string;
}

export const QML_PRESETS: Record<string, QmlPreset> = {
  sakuga: {
    id: "sakuga",
    label: "Anime Scene Card",
    version: "auto",
    description: "Qt Quick + QtGraphicalEffects DropShadow + live SDDM mock bindings in Sakuga palette.",
    source: `import QtQuick 2.15
import QtQuick.Controls 2.15
import QtGraphicalEffects 1.15

Rectangle {
    id: root
    color: "#14182e"
    property int hits: 0
    property string burstWord: "READY"

    // Subtle halftone cel backdrop
    Repeater {
        model: 12
        Rectangle {
            x: (index % 4) * 220 + 24
            y: Math.floor(index / 4) * 190 + 20
            width: 14
            height: 14
            radius: 7
            color: "#2b2868"
        }
    }

    // Hard offset lavender cel shadow
    Rectangle {
        width: card.width
        height: card.height
        x: card.x + 10
        y: card.y + 10
        radius: 18
        color: "#b8b3ff"
    }

    Rectangle {
        id: card
        width: Math.min(parent.width - 48, 430)
        height: 278
        anchors.centerIn: parent
        radius: 18
        color: "#ffffff"
        border.color: "#1d1a4a"
        border.width: 4

        layer.enabled: true
        layer.effect: DropShadow {
            horizontalOffset: 0
            verticalOffset: 8
            radius: 14
            color: "#401d1a4a"
        }

        Column {
            anchors.centerIn: parent
            width: parent.width - 48
            spacing: 12

            Rectangle {
                anchors.horizontalCenter: parent.horizontalCenter
                width: badgeText.implicitWidth + 24
                height: 28
                radius: 14
                color: "#ff5fa8"
                border.color: "#1d1a4a"
                border.width: 2.5

                Text {
                    id: badgeText
                    anchors.centerIn: parent
                    color: "#ffffff"
                    font.pixelSize: 12
                    font.bold: true
                    text: "QT 6.8.3 WASM  •  " + root.burstWord
                }
            }

            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                color: "#1d1a4a"
                font.pixelSize: 22
                font.bold: true
                text: sddm.hostName + " :: " + (userModel.lastUser || "demo")
            }

            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                color: "#5a4fd8"
                font.pixelSize: 14
                text: "Session: " + (sessionModel.count > 0 ? sessionModel.get(sessionModel.lastIndex).name : "Wayland") +
                      "  |  Dim: " + (config.stringValue("DimBackground") || "0.20")
            }

            Row {
                anchors.horizontalCenter: parent.horizontalCenter
                spacing: 12

                Button {
                    text: "Strike QML (" + root.hits + ")"
                    onClicked: {
                        root.hits++
                        root.burstWord = root.hits % 2 === 0 ? "DON!" : "SHU!"
                        card.scale = 0.94
                        bounceBack.restart()
                    }
                }

                Button {
                    text: "Test Login"
                    onClicked: sddm.login(userModel.lastUser, "demo", sessionModel.lastIndex)
                }
            }
        }

        NumberAnimation {
            id: bounceBack
            target: card
            property: "scale"
            to: 1.0
            duration: 280
            easing.type: Easing.OutBack
        }
    }

    Connections {
        target: sddm
        function onLoginSucceeded() { root.burstWord = "LOGIN OK!" }
        function onLoginFailed() { root.burstWord = "LOGIN DENIED" }
    }
}`,
  },
  sddm: {
    id: "sddm",
    label: "SDDM + Plasma Shims",
    version: "auto",
    description: "Uses SddmComponents 2.0, KDE Plasma 3.0 shims, and mocked sddm/userModel/sessionModel globals.",
    source: `import QtQuick 2.15
import QtQuick.Controls 2.15
import SddmComponents 2.0 as SDDM
import org.kde.plasma.components 3.0 as Plasma
import org.kde.plasma.core 2.0 as Core

Rectangle {
    color: "#18153d"
    property string loginNote: "Click Login to test sddm.login()"

    SDDM.Clock {
        anchors.top: parent.top
        anchors.topMargin: 28
        anchors.horizontalCenter: parent.horizontalCenter
        color: "#ffffff"
    }

    Rectangle {
        anchors.centerIn: parent
        width: Math.min(parent.width - 40, 340)
        height: 280
        radius: 16
        color: "#ffffff"
        border.color: "#1d1a4a"
        border.width: 3

        Column {
            anchors.centerIn: parent
            width: parent.width - 44
            spacing: 10

            Plasma.Label {
                text: "Host: " + sddm.hostName + "  |  User: " + userModel.lastUser
                color: "#1d1a4a"
                font.bold: true
            }
            Plasma.TextField {
                id: pass
                width: parent.width
                echoMode: TextInput.Password
                placeholderText: "Password (mocked)"
            }
            Plasma.Button {
                width: parent.width
                text: "Login (" + sessionModel.lastSession + ")"
                onClicked: sddm.login(userModel.lastUser, pass.text, sessionModel.lastIndex)
            }
            Plasma.Label {
                width: parent.width
                wrapMode: Text.WordWrap
                text: loginNote
                color: "#5a4fd8"
            }
            Row {
                spacing: 8
                Button { text: "PowerOff"; enabled: sddm.canPowerOff; onClicked: sddm.powerOff() }
                Button { text: "Reboot"; enabled: sddm.canReboot; onClicked: sddm.reboot() }
                Button { text: "Suspend"; enabled: sddm.canSuspend; onClicked: sddm.suspend() }
            }
        }
    }

    Connections {
        target: sddm
        function onLoginSucceeded() { loginNote = "Login succeeded! (sddm.loginSucceeded)" }
        function onLoginFailed() { loginNote = "Login failed! Toggle Mock Login Succeeds in SDDM tab." }
        function onInformationMessage(msg) { loginNote = "Signal: " + msg }
    }
}`,
  },
  legacy: {
    id: "legacy",
    label: "Qt 5 Legacy Rewrite",
    version: "6.8",
    description: "Legacy Controls 1.4, QtGraphicalEffects, FontLoader, and RegExpValidator rewritten live by transformQmlImports().",
    source: `import QtQuick 2.12
import QtQuick.Controls 1.4
import QtGraphicalEffects 1.0

Rectangle {
    color: "#1b1744"

    FontLoader {
        id: legacyFont
        name: "Nunito"
    }

    RegExpValidator {
        id: codeValidator
        regExp: /[A-Z0-9-]+/
    }

    ExclusiveGroup {
        id: modeGroup
    }

    Rectangle {
        anchors.centerIn: parent
        width: 340
        height: 220
        radius: 16
        color: "#ffffff"
        border.color: "#ff5fa8"
        border.width: 3

        layer.enabled: true
        layer.effect: Glow {
            radius: 12
            color: "#80ff5fa8"
        }

        Column {
            anchors.centerIn: parent
            spacing: 12

            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                font.family: legacyFont.name
                font.pixelSize: 20
                font.bold: true
                color: "#1d1a4a"
                text: "Legacy Qt 5 Adapted!"
            }

            Text {
                anchors.horizontalCenter: parent.horizontalCenter
                color: "#5a4fd8"
                font.pixelSize: 13
                text: "FontLoader status: " + legacyFont.status + "  •  RegExp -> RegularExpression"
            }

            TextField {
                width: 240
                anchors.horizontalCenter: parent.horizontalCenter
                placeholderText: "Uppercase alphanumeric"
                validator: codeValidator
            }
        }
    }
}`,
  },
  effects: {
    id: "effects",
    label: "Layouts + VKB + Media",
    version: "auto",
    description: "QtQuick.Layouts, LinearGradient shim, and VirtualKeyboard InputPanel.",
    source: `import QtQuick
import QtQuick.Controls
import QtQuick.Layouts
import Qt5Compat.GraphicalEffects
import QtQuick.VirtualKeyboard

Rectangle {
    color: "#14182e"

    LinearGradient {
        anchors.fill: parent
        start: Qt.point(0, 0)
        end: Qt.point(width, height)
        GradientStop { position: 0.0; color: "#1d1a4a" }
        GradientStop { position: 1.0; color: "#2d256e" }
    }

    ColumnLayout {
        anchors.centerIn: parent
        spacing: 14
        width: Math.min(parent.width - 40, 360)

        Label {
            Layout.alignment: Qt.AlignHCenter
            color: "#ffffff"
            font.pixelSize: 22
            font.bold: true
            text: "Qt 6 Layouts & Virtual Keyboard"
        }

        Slider {
            id: speedSlider
            Layout.fillWidth: true
            from: 1; to: 100; value: 60
        }

        Label {
            Layout.alignment: Qt.AlignHCenter
            color: "#ff5fa8"
            font.bold: true
            text: "Spring Velocity: " + Math.round(speedSlider.value) + "%"
        }

        TextField {
            Layout.fillWidth: true
            placeholderText: "Focus or toggle VKB below..."
        }

        Button {
            Layout.alignment: Qt.AlignHCenter
            text: vkb.active ? "Hide Virtual Keyboard" : "Show Virtual Keyboard"
            onClicked: vkb.active = !vkb.active
        }
    }

    InputPanel {
        id: vkb
        anchors.bottom: parent.bottom
        anchors.horizontalCenter: parent.horizontalCenter
        width: Math.min(parent.width - 24, 600)
        active: false
    }
}`,
  },
};
