@flow:PUB-COMPARE-DOWNLOAD @role:public @ui-verified
Feature: Download the comparison report
  As a student I want to download my comparison so that I can share it with my family offline.

  Background:
    Given I am signed in as a student and I have at least two colleges in my comparison
    And I open the "Compare" page

  Scenario: Student downloads the report
    When I choose "Download Report"
    Then a report file of the compared colleges is prepared and saved to my device

  Scenario: Fewer than two colleges are compared
    Given only one college is in my comparison
    Then I do not see "Download Report"
    And I see "Add another college" to add a second

  Scenario: Signed-out visitor
    Given I am signed out
    When I open the "Compare" page
    Then I am asked to sign in as a student and no report can be downloaded
