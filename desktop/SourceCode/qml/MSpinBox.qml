import QtQuick 2.9
import QtQuick.Controls 2.15

Rectangle{
    border.width: 4
    border.color: "grey"
    color: "transparent"
    width: 100
    height: 40
    property alias value :control.value
    property alias minimumValue : control.from
    property alias maximumValue : control.to
    SpinBox{
        id:control
        anchors.centerIn: parent
        width: parent.width
        height: parent.height
        editable: true
        stepSize: 1
        property color displayTextColor : "white"
        contentItem: TextInput {
            text: control.textFromValue(control.value, control.locale)
            font: control.font
            color: control.displayTextColor
            selectByMouse: false
            selectionColor: "#88888853"
            selectedTextColor:control.displayTextColor
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.verticalCenter: parent.verticalCenter
            horizontalAlignment: Qt.AlignHCenter
            verticalAlignment: Qt.AlignBottom
            readOnly: !control.editable
            validator: control.validator
            inputMethodHints: Qt.ImhFormattedNumbersOnly
        }
    }
}
