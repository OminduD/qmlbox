export interface QmlPreset {
  id: string;
  label: string;
  version: string;
  description: string;
  source: string;
}

export const QML_PRESETS: Record<string, QmlPreset> = {
  preview: {
    id: "preview",
    label: "QML Scene Card",
    version: "auto",
    description: "Qt Quick + Canvas speedlines + QtGraphicalEffects DropShadow + styled controls and SDDM mocks.",
    source: `import QtQuick 2.15
import QtQuick.Controls 2.15
import QtGraphicalEffects 1.15

Rectangle {
    id: root
    color: "#14182e"
    property int hits: 0
    property int charge: 50
    property string burstWord: "READY"
    property var sfxList: ["READY", "DON!", "SHU!", "BAM!", "MAX!"]

    // Anime cosmos sky backdrop + speedline Canvas
    Canvas {
        id: bgCanvas
        anchors.fill: parent
        onWidthChanged: requestPaint()
        onHeightChanged: requestPaint()
        onPaint: {
            var ctx = getContext("2d");
            var w = width, h = height;
            ctx.clearRect(0, 0, w, h);

            var grad = ctx.createLinearGradient(0, 0, w, h);
            grad.addColorStop(0, "#121530");
            grad.addColorStop(0.55, "#1d1a4a");
            grad.addColorStop(1, "#2a1c56");
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, w, h);

            // Halftone dot grid
            ctx.fillStyle = "rgba(184, 179, 255, 0.16)";
            for (var x = 22; x < w; x += 36) {
                for (var y = 22; y < h; y += 36) {
                    ctx.beginPath();
                    ctx.arc(x, y, 2.2, 0, Math.PI * 2);
                    ctx.fill();
                }
            }

            // Radial manga speed-lines
            var cx = w / 2, cy = h / 2;
            ctx.strokeStyle = "rgba(255, 95, 168, 0.22)";
            ctx.lineWidth = 2;
            for (var i = 0; i < 24; i++) {
                var a = (i / 24) * Math.PI * 2;
                ctx.beginPath();
                ctx.moveTo(cx + Math.cos(a) * 145, cy + Math.sin(a) * 125);
                ctx.lineTo(cx + Math.cos(a) * Math.max(w, h), cy + Math.sin(a) * Math.max(w, h));
                ctx.stroke();
            }
        }
    }

    // Hard offset pink + lavender cel shadows
    Rectangle {
        width: card.width
        height: card.height
        x: card.x + 11
        y: card.y + 11
        radius: 18
        color: "#ff5fa8"
    }
    Rectangle {
        width: card.width
        height: card.height
        x: card.x + 6
        y: card.y + 6
        radius: 18
        color: "#b8b3ff"
    }

    Rectangle {
        id: card
        width: Math.min(parent.width - 30, 458)
        height: Math.min(parent.height - 30, 356)
        anchors.centerIn: parent
        radius: 18
        color: "#ffffff"
        border.color: "#1d1a4a"
        border.width: 3.5

        layer.enabled: true
        layer.effect: DropShadow {
            horizontalOffset: 0
            verticalOffset: 10
            radius: 16
            color: "#441d1a4a"
        }

        // Dark indigo cel header bar
        Rectangle {
            id: headerBar
            anchors.top: parent.top
            anchors.left: parent.left
            anchors.right: parent.right
            height: 50
            radius: 15
            color: "#1d1a4a"

            Rectangle {
                anchors.bottom: parent.bottom
                anchors.left: parent.left
                anchors.right: parent.right
                height: 16
                color: "#1d1a4a"
            }

            Row {
                anchors.left: parent.left
                anchors.leftMargin: 16
                anchors.verticalCenter: parent.verticalCenter
                spacing: 8

                Rectangle {
                    id: liveDot
                    width: 10
                    height: 10
                    radius: 5
                    anchors.verticalCenter: parent.verticalCenter
                    color: "#ff5fa8"

                    SequentialAnimation on scale {
                        loops: Animation.Infinite
                        NumberAnimation { to: 1.35; duration: 600 }
                        NumberAnimation { to: 0.9; duration: 600 }
                    }
                }

                Text {
                    anchors.verticalCenter: parent.verticalCenter
                    color: "#ffffff"
                    font.pixelSize: 12
                    font.bold: true
                    text: "QT 6.8.3 WASM SANDBOX"
                }
            }

            Rectangle {
                anchors.right: parent.right
                anchors.rightMargin: 14
                anchors.verticalCenter: parent.verticalCenter
                width: badgeText.implicitWidth + 20
                height: 26
                radius: 13
                color: "#ff5fa8"
                border.color: "#ffffff"
                border.width: 1.5

                Text {
                    id: badgeText
                    anchors.centerIn: parent
                    color: "#ffffff"
                    font.pixelSize: 12
                    font.bold: true
                    text: root.burstWord
                }
            }
        }

        Column {
            anchors.top: headerBar.bottom
            anchors.bottom: parent.bottom
            anchors.left: parent.left
            anchors.right: parent.right
            anchors.margins: 18
            spacing: 12

            Text {
                width: parent.width
                elide: Text.ElideRight
                horizontalAlignment: Text.AlignHCenter
                color: "#1d1a4a"
                font.pixelSize: 21
                font.bold: true
                text: sddm.hostName + " :: " + (userModel.lastUser || "demo")
            }

            // Live mocked SDDM telemetry chips
            Row {
                anchors.horizontalCenter: parent.horizontalCenter
                spacing: 8

                Rectangle {
                    width: chipSession.implicitWidth + 18
                    height: 28
                    radius: 8
                    color: "#f4f2ff"
                    border.color: "#b8b3ff"
                    border.width: 2
                    Text {
                        id: chipSession
                        anchors.centerIn: parent
                        color: "#4338ca"
                        font.pixelSize: 12
                        font.bold: true
                        text: sessionModel.count > 0 ? sessionModel.get(sessionModel.lastIndex).name : "Wayland"
                    }
                }

                Rectangle {
                    width: chipDim.implicitWidth + 18
                    height: 28
                    radius: 8
                    color: "#f4f2ff"
                    border.color: "#b8b3ff"
                    border.width: 2
                    Text {
                        id: chipDim
                        anchors.centerIn: parent
                        color: "#1d1a4a"
                        font.pixelSize: 12
                        font.bold: true
                        text: "Dim " + (config.stringValue("DimBackground") || "0.20")
                    }
                }

                Rectangle {
                    width: chipLogin.implicitWidth + 18
                    height: 28
                    radius: 8
                    color: sddm.loginSucceeds ? "#ecfdf5" : "#fff1f2"
                    border.color: "#1d1a4a"
                    border.width: 2
                    Text {
                        id: chipLogin
                        anchors.centerIn: parent
                        color: "#1d1a4a"
                        font.pixelSize: 12
                        font.bold: true
                        text: sddm.loginSucceeds ? "Login OK" : "Deny Mode"
                    }
                }
            }

            // Interactive cel power gauge
            Rectangle {
                width: parent.width
                height: 52
                radius: 12
                color: "#f6f5ff"
                border.color: "#1d1a4a"
                border.width: 2

                Column {
                    anchors.fill: parent
                    anchors.margins: 9
                    spacing: 6

                    Item {
                        width: parent.width
                        height: 15
                        Text {
                            anchors.left: parent.left
                            color: "#524c86"
                            font.pixelSize: 11
                            font.bold: true
                            text: "SCENE CHARGE LEVEL"
                        }
                        Text {
                            anchors.right: parent.right
                            color: "#ff5fa8"
                            font.pixelSize: 12
                            font.bold: true
                            text: root.charge + "%"
                        }
                    }

                    Rectangle {
                        id: meterTrack
                        width: parent.width
                        height: 10
                        radius: 5
                        color: "#dcd9ff"
                        border.color: "#1d1a4a"
                        border.width: 1.5

                        Rectangle {
                            height: parent.height - 3
                            anchors.verticalCenter: parent.verticalCenter
                            anchors.left: parent.left
                            anchors.leftMargin: 1.5
                            radius: 4
                            color: root.charge >= 100 ? "#5a4fd8" : "#ff5fa8"
                            width: Math.max(10, (parent.width - 3) * (root.charge / 100))
                            Behavior on width {
                                NumberAnimation { duration: 240; easing.type: Easing.OutBack }
                            }
                        }
                    }
                }
            }

            // Custom anime cel action buttons
            Row {
                anchors.horizontalCenter: parent.horizontalCenter
                spacing: 10

                Button {
                    id: strikeBtn
                    text: "Strike (" + root.hits + ")"
                    implicitHeight: 38
                    implicitWidth: strikeTxt.implicitWidth + 28
                    background: Rectangle {
                        radius: 10
                        color: strikeBtn.down ? "#df3d8a" : (strikeBtn.hovered ? "#ff77b5" : "#ff5fa8")
                        border.color: "#1d1a4a"
                        border.width: 2.5
                    }
                    contentItem: Text {
                        id: strikeTxt
                        text: strikeBtn.text
                        color: "#ffffff"
                        font.pixelSize: 13
                        font.bold: true
                        horizontalAlignment: Text.AlignHCenter
                        verticalAlignment: Text.AlignVCenter
                    }
                    onClicked: {
                        root.hits++
                        root.charge = root.charge >= 100 ? 25 : root.charge + 25
                        root.burstWord = root.sfxList[((root.hits - 1) % (root.sfxList.length - 1)) + 1]
                        card.scale = 0.94
                        bounceBack.restart()
                    }
                }

                Button {
                    id: loginBtn
                    text: "Test Login"
                    implicitHeight: 38
                    implicitWidth: loginTxt.implicitWidth + 24
                    background: Rectangle {
                        radius: 10
                        color: loginBtn.down ? "#a49ef8" : (loginBtn.hovered ? "#e5e2ff" : "#eeecff")
                        border.color: "#1d1a4a"
                        border.width: 2.5
                    }
                    contentItem: Text {
                        id: loginTxt
                        text: loginBtn.text
                        color: "#1d1a4a"
                        font.pixelSize: 13
                        font.bold: true
                        horizontalAlignment: Text.AlignHCenter
                        verticalAlignment: Text.AlignVCenter
                    }
                    onClicked: sddm.login(userModel.lastUser, "demo", sessionModel.lastIndex)
                }

                Button {
                    id: resetBtn
                    text: "Reset"
                    implicitHeight: 38
                    implicitWidth: resetTxt.implicitWidth + 22
                    background: Rectangle {
                        radius: 10
                        color: resetBtn.down ? "#ecebff" : (resetBtn.hovered ? "#f7f6ff" : "#ffffff")
                        border.color: "#1d1a4a"
                        border.width: 2.5
                    }
                    contentItem: Text {
                        id: resetTxt
                        text: resetBtn.text
                        color: "#1d1a4a"
                        font.pixelSize: 13
                        font.bold: true
                        horizontalAlignment: Text.AlignHCenter
                        verticalAlignment: Text.AlignVCenter
                    }
                    onClicked: {
                        root.hits = 0
                        root.charge = 50
                        root.burstWord = "READY"
                    }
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
        function onLoginFailed() { root.burstWord = "DENIED!" }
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
