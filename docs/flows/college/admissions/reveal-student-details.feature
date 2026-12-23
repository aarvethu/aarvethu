@flow:COLL-ADMISSIONS-REVEAL @role:college @ui-verified
Feature: Reveal a confirmed student's details
  As a college partner I want to reveal the contact details of a confirmed student so that I can reach them about enrolment.

  Background:
    Given I am signed in as a college partner and I open the "Admissions" tab of the college console

  Scenario: College reveals a confirmed student
    When I choose "Reveal 100" on a confirmed admission
    Then 100 credits are used for the reveal
    And the student contact details are shown

  Scenario: Not enough credits
    Given my college has fewer credits than the reveal costs
    When I choose "Reveal 100"
    Then the reveal is refused and I am told to top up credits
    And no contact details are shown

  Scenario: Offer has not yet become an admission
    Given an offer is still awaiting the admission fee
    Then it appears only under "Show offers awaiting fee"
    And it cannot be revealed
