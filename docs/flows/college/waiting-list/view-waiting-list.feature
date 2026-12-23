@flow:COLL-WAITING-LIST @role:college @ui-verified
Feature: View the waiting list
  As a college partner I want to see which students are waiting for a seat so that I can proceed if a seat opens.

  Background:
    Given I am signed in as a college partner and I open the "Compliance" tab of the college console

  Scenario: College sees the seats waiting list
    Then I see "Seats waiting list" with the waiting students and the courses they are waiting for

  Scenario: Nothing on the waiting list
    Then the list is empty
    And no error is shown

  Scenario: College saves a waiting-list note
    When I edit a row and choose "Save"
    Then my change is saved
