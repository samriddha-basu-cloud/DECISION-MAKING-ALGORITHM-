import QtQuick 2.9

Rectangle{
    property alias text: _text.text
    property color textColor : "black"
    border.width: 4
    border.color: "grey"
    color: "white"
    width:{
        if(autoWidth){
            let newWidth = _text.width+2*innerPading+2*border.width;
            if(newWidth < minWidth ) return minWidth;
            else return newWidth;
        }
        else return 100
    }
    height: 37
    property int innerPading :4
    property bool autoWidth : false
    property int minWidth : 30
    Text {
       id:_text
       anchors.centerIn: parent
       width: autoWidth ? implicitWidth :  parent.width-2*padding-2*border.width
       height: parent.height-2*padding-2*border.width
       horizontalAlignment: Text.AlignHCenter
       verticalAlignment: Text.AlignVCenter
       font.bold: true
       color: textColor
    }
}
