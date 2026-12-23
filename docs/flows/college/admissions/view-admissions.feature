@flow:COLL-ADMISSIONS-VIEW @role:college @ui-verified
Feature: View confirmed admissions
  As a college partner I want to see confirmed admissions and offers awaiting fee so that I can plan seats.

  Background:
    Given I am signed in as a college partner and I open the "Admissions" tab of the college console

  Scenario: College sees admissions
    Then I see the "Admissions" tab with "Confirmed admissions", "Offers awaiting fee" and "College app-fee share"
    And I see the "Enrolled students" list with confirmed students
    And I see "Show offers awaiting fee"

  Scenario: Show offers awaiting fee
    When I choose "Show offers awaiting fee"
    Then students who accepted an offer but have not paid the admission fee are listed

  Scenario: No admissions yet
    Then I see "No admissions yet"
    And I see "Issue an offer from the Applications tab; confirmed students appear here."

  Scenario: College opens a confirmed student
    When I choose "View details"
    Then the details are shown without exposing private student identifiers
