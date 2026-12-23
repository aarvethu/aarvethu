@flow:COLL-SEATS-SAVE @role:college @ui-verified
Feature: Update seat counts
  As a college partner I want to update the number of seats per course so that students see the current availability.

  Background:
    Given I am signed in as a college partner and I open the "Seats" tab of the college console

  Scenario: College updates a seat count
    When I change the seat number for a course
    And I save the change
    Then the new count is saved
    And "Total seats" shows the updated total

  Scenario: Invalid seat count
    When I enter a negative or non-numeric number
    Then the change is refused or the field stays invalid
    And nothing is saved

  Scenario: No permission
    Given I am signed out
    When I try to change seats
    Then I am asked to sign in as a college partner and nothing is saved
