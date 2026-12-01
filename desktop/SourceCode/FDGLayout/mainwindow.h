/*
MIT License
Copyright (c) 2021 Ramesh Choudhary
*/

#ifndef MAINWINDOW_H
#define MAINWINDOW_H

#include <QMainWindow>
#include<graphLayout.h>
#include<view.h>

namespace Ui {
class MainWindow;
}

class MainWindow : public QMainWindow
{
    Q_OBJECT
public:
    explicit MainWindow(QWidget *parent = nullptr);
    ~MainWindow();

public slots:
    void loadFromAdjacencyMatrix(QString data);
    void loadFromAdjacencyMatrix(QList<QList<bool>> ,QStringList nodeNameList);
    void fitInView();

private slots:
    void on_animationSpeedSpinBox_valueChanged(int arg1);
    void on_nodeSizeSpinBox_valueChanged(int arg1);
    void on_EdgeSizeSpinBox_valueChanged(int arg1);
    void on_dragSpinBox_valueChanged(int arg1);
    void on_maxSpeedSpinBox_valueChanged(int arg1);
    void on_mechanicalForceSlider_valueChanged(int value);
    void on_electricalForceSlider_valueChanged(int value);

private:
    Ui::MainWindow *ui;
    Scene * scene;
    View * view;
    GraphLayout * graphLayout;
    int edgeWidthFactor=3;
    int nodeRadiusFactor=25;

    // QWidget interface
protected:
    void resizeEvent(QResizeEvent *event) override;
};
#endif // MAINWINDOW_H
