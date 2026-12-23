@flow:COLL-SEATS-VIEW @role:college @ui-verified
Feature: View the seat matrix
  As a college partner I want to see seats per course and their verification state so that students see accurate availability.

  Background:
    Given I am signed in as a college partner and I open the "Seats" tab of the college console

  Scenario: College sees the seat matrix
    Then I see "Total seats" with the total
    And each course shows its seat count with a badge "Live verified", "Recently verified" or "Information only"

  Scenario: No courses yet
    Given I have not added any course
    Then I see "No courses added yet — add courses first."

  Scenario: Changing the course filter
    When I filter by course
    Then only that course seat row is shown
