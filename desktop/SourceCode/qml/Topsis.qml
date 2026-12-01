import QtQuick.Controls 2.5
import QtQuick 2.15
import QtQuick.Controls.Material 2.3
import QtQml.Models 2.14
import QtQuick.Controls 2.15
import QtCharts 2.0
import DMA 1.0

Page
{
    id:page
    anchors.fill: parent
    TopSisMethod{
        id:topsisMethod
        dataModel.rows:alternatives.value
        dataModel.columns: criteria.value
        dataModel.defaultDataText: "0"
        dataModel.dataListCount: decisionMakerSpinBox.value
        dataModel.currentDataIndex: 0
        dataModel.defaultHHeaderText: "Criteria"
        dataModel.defaultVHeaderText: "Alternative"
        dataModel.showHeaderIndex: true
        onErrorOccured: function(errorString){
            toaster.toast(errorString,4000);
        }
        onInvalidDataInCell: function(row,column){
            table.higlightCellForError(row,column);
        }
    }

    ScrollView {
        anchors.fill: parent
        contentWidth: page.width
        contentHeight: inputColumn.height+outputColumn.height
        clip: true
        Column{
            id:inputColumn
            spacing: 5
            padding: 5
            width: parent.width
            Row{
                spacing: 5
                MSpinLabel{
                    id:alternatives
                    text:"Alternatives"
                }
                MSpinLabel{
                    id:criteria
                    text:"Criteria"
                }
                MSpinLabel{
                    id:subGroupSpinBox
                    text:"Sub Group"
                    min:1
                }
                MSpinLabel{
                    id:decisionMakerSpinBox
                    text:"Decision Maker"
                    min:1
                }
            }   // Row End
            Line{follow:page}

            MLabel{
                autoWidth: true
                text:"Weights"
                color: "cyan"
            }
            TextArea{
                id:weightTextField
                width: page.width
                wrapMode: "WordWrap"
                implicitWidth: 40
                padding: 5
                Keys.onPressed: function(keyEvent){
                    if (keyEvent.key === Qt.Key_V && keyEvent.modifiers & Qt.ControlModifier) {
                        let pastedText = clipboard.commaFormatedText();
                        if(pastedText!==""){
                            text = pastedText;
                            keyEvent.accepted = true
                        }
                    }
                }
            }

            Table{
                id:table
                property int subgroup : subGroupSpinBox.value
                minimizeParent : inputColumn
                maximizeParent: page
                cellWidth : {
                    let cellWidth
                    if(subgroup<=2) cellWidth = 100
                    else cellWidth = subgroup*50
                    if(cellWidth>500)cellWidth = 500
                    return cellWidth;
                }
                model: topsisMethod.dataModel

                header:Row{
                    spacing: 5
                    height: 37
                    MLabel{
                        id: dmLabel
                        autoWidth: true
                        text:"Variables"
                        color: "cyan"
                    }
                    MButton{
                        anchors.verticalCenter: dmLabel.verticalCenter
                        text: "Prev"
                        enabled: topsisMethod.dataModel.currentDataIndex>0
                        onClicked:  topsisMethod.dataModel.currentDataIndex--;
                    }
                    MLabel{
                        autoWidth: true
                        text:"Table "+(topsisMethod.dataModel.currentDataIndex+1)
                        color: "cyan"
                    }
                    MButton{
                        anchors.verticalCenter: dmLabel.verticalCenter
                        text: "Next"
                        enabled: topsisMethod.dataModel.currentDataIndex<decisionMakerSpinBox.value-1
                        onClicked:  topsisMethod.dataModel.currentDataIndex++;
                    }
                }
            }
        } // Input Column

        Column{
            id:outputColumn
            spacing: 5
            padding: 5
            width: parent.width
            anchors.top: inputColumn.bottom
            Line{ follow:page}
            MLabel{
                autoWidth: true
                color: "cyan"
                text: "Solution"
            }
            TextArea{
                id:outPutTextArea
                width: parent.width
                readOnly: true
                padding: 5
                wrapMode: "WordWrap"
            }
        }
    }

    ChartViewPopup{
        id:chartViewPopup
        parent: page
        width: parent.width
        height: parent.height
    }


    HtmlView{
        id:htmlView
        method:topsisMethod
    }

    footer:Rectangle
    {
        id:footer
        anchors.bottom: parent.bottom
        width:page.width
        height: 50
        color: "#268282"

        Row
        {
            anchors.centerIn: parent
            width: parent.width*0.98
            height: parent.height*0.9
            spacing: 4
            x:2;y:2
            Button
            {
                width: implicitWidth
                height: parent.height
                text: "See example"
                font.pixelSize: 15
                onClicked:
                {
                    forceActiveFocus();
                    weightTextField.text = "0.23 , 0.34 , 0.43"
                    alternatives.value = 5;
                    criteria.value = 4;
                    decisionMakerSpinBox.value = 3
                    subGroupSpinBox.value = 3
                    topsisMethod.setExampleDecisionMakerData()
                    criteria.value = 5;
                    criteria.value = 4;
                }
            }
            Button
            {
                width: implicitWidth
                height: parent.height
                text: "Calculate"
                font.pixelSize: 15
                onClicked:{
                    forceActiveFocus();
                    //chart.visible=false;
                    // chartViewPopup.close()
                    outPutTextArea.text = topsisMethod.calculate(alternatives.value,criteria.value,subGroupSpinBox.value,
                                                                 decisionMakerSpinBox.value,weightTextField.text,resultonlyCheckBox.checked)
                }
            }

            Button
            {
                id:clearButton
                width: implicitWidth
                height: parent.height
                text: "Clear"
                font.pixelSize: 15
                onClicked:
                {
                    forceActiveFocus();
                    outPutTextArea.clear();
                    topsisMethod.dataModel.currentDataIndex=0;
                    alternatives.value = 0;
                    criteria.value = 0;
                    subGroupSpinBox.value =1;
                    decisionMakerSpinBox.value=1
                    weightTextField.clear();
                    topsisMethod.clear();
                    //                    chart.visible=false;
                }
            }

            Button
            {
                width: implicitWidth
                height: parent.height
                text: "Show Steps"
                enabled: !resultonlyCheckBox.checked
                font.pixelSize: 15
                onClicked : {
                    if( !htmlView.visible ){
                        if(topsisMethod.hasSteps())
                            htmlView.visible = true
                        else toaster.toast("No data found,try after calculate.",3000)
                    }
                }
            }


            Button
            {
                id:plotButon
                width: implicitWidth
                height: parent.height
                text: "Plot Graph"
                font.pixelSize: 15
                onClicked : {
                    let ranks  = topsisMethod.getAlternativesRankList();
                    if(outPutTextArea.text!=="" && ranks.length>1){
                        chartViewPopup.rankValues = ranks
                        chartViewPopup.barValues = topsisMethod.getAlternativesResultList();
                        chartViewPopup.addSeries();
                        chartViewPopup.open()
                    }
                    else toaster.toast("No data found,try after calculate.",3000)
                }
            }

            CheckBox
            {
                id:resultonlyCheckBox
                width: implicitWidth
                height: parent.height*0.70
                anchors.verticalCenter : clearButton.verticalCenter
                anchors.verticalCenterOffset: 2
                text: "Result Only"
                font.bold: true
                checked: true;
                background: Rectangle{
                    color:"#80808080"
                    border.width: 1
                    border.color: "#4f5854"
                }
                Material.accent: "cyan"
                Material.foreground: "white"
            }
        }
    }

    CToaster{ id:toaster}
}
